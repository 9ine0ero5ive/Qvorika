import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, date, download, formState, Frame, Home, kinds, label, message, Notice, Picture, t, tr, useSession, values,
  type Form, type Item, type Kind, type Question } from './app-core';
import { completionSound } from './browser/completion-sound';
import Glyph from './Glyph';

const blankItem = (): Item => ({ id: crypto.randomUUID(), text: '' });
const questionTypes = (type: Form['type']): Kind[] => type === 'test'
  ? ['single', 'multi', 'order', 'match', 'number', 'short', 'blanks'] : ['single', 'multi', 'scale', 'text'];
const noItems = (kind: Kind) => ['number', 'short', 'blanks', 'scale', 'text'].includes(kind);
const emptyQuestion = (kind: Kind, id: string = crypto.randomUUID()): Question =>
  ({ id, kind, text: '', points: 1, items: noItems(kind) ? [] : [blankItem(), blankItem()],
    pairs: kind === 'match' ? [blankItem(), blankItem()] : [], required: true });
const endpoint = (id: string) => '/api/forms/' + encodeURIComponent(id);
const formLink = (id: string) => '/app/' + encodeURIComponent(id);
const guestLink = (slug: string) => new URL('/take/' + encodeURIComponent(slug), location.origin).href;
const allowedPhoto = async (file: File, width: number, limit: number) => {
  if (!file.type.startsWith('image/') || file.size > 12_000_000) throw Error(t('Фото имеет недопустимый формат или размер.'));
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    let scale = Math.min(1, width / Math.max(image.width, image.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) break;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL('image/webp', Math.max(.44, .87 - attempt * .06));
      if (result.startsWith('data:image/webp;base64,') && result.length <= limit) return result;
      scale *= .8;
    }
    throw Error(t('Фото имеет недопустимый формат или размер.'));
  } finally { image.close(); }
};

function ImageField({ source, name, size, maximum, update }: { source?: string; name: string; size: number; maximum: number; update: (value: string) => void }) {
  const [error, setError] = useState('');
  return <div className="row-actions image-field">
    <Picture source={source} />
    <label className="button button-outline small">{name}<input className="sr-only" type="file" accept="image/*"
      onChange={async event => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        try { update(await allowedPhoto(file, size, maximum)); setError(''); } catch (issue) { setError(message(issue)); }
        finally { input.value = ''; }
      }} /></label>
    {source && <button className="link-button" type="button" onClick={() => update('')}>{t('Убрать фото')}</button>}
    <Notice error>{error}</Notice>
  </div>;
}

function Share({ form, update }: { form: Form; update: (form: Form) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);
  const [readyUrl, setReadyUrl] = useState('');
  const url = guestLink(form.slug);
  useEffect(() => {
    if (!opened || readyUrl === url) return;
    let active = true;
    void import('./browser/qr').then(({ drawQr }) => {
      if (!active || !canvas.current) return;
      drawQr(canvas.current, url);
      setReadyUrl(url);
    }).catch(issue => { if (active) setError(message(issue)); });
    return () => { active = false; };
  }, [opened, readyUrl, url]);
  return <>
    <button className="button button-outline small" type="button" onClick={() => {
      setError('');
      dialog.current?.showModal();
      setOpened(true);
    }}>{t('Ссылка и QR')}</button>
    <dialog ref={dialog} className="card share-dialog" aria-label={t('Ссылка и QR')} onClose={() => setOpened(false)}>
      <h2>{t('Ссылка и QR')}</h2><canvas className="qr-code" ref={canvas} aria-label="QR" hidden={readyUrl !== url} /><p><a href={url}>{url}</a></p>
      {form.visibility === 'private' && <p>{t('Код доступа:')} <strong>{form.invitationCode}</strong></p>}
      <div className="row-actions">
        <button className="button button-outline" onClick={() => void navigator.clipboard.writeText(url).catch(issue => setError(message(issue)))}>{t('Скопировать ссылку')}</button>
        <button className="button button-outline" disabled={readyUrl !== url} onClick={() => {
          if (canvas.current) Object.assign(document.createElement('a'), { download: 'qvorika-qr.png', href: canvas.current.toDataURL() }).click();
        }}>{t('Скачать QR')}</button>
        {form.state === 'published' && form.visibility === 'private' && <button className="button button-outline" onClick={async () => {
          if (!confirm(t('Обновить ссылку и код доступа?'))) return;
          try { update(await api<Form>(endpoint(form.id) + '/rotate', 'POST')); } catch (issue) { setError(message(issue)); }
        }}>{t('Обновить ссылку')}</button>}
        <button className="button button-blue" onClick={() => dialog.current?.close()}>{t('Закрыть')}</button>
      </div><Notice error>{error}</Notice>
    </dialog>
  </>;
}

type Mutate = (action: string, method?: string, data?: unknown) => Promise<void>;
function Actions({ form, run, share, backup, showEditor = false }: {
  form: Form; run: Mutate; share: (value: Form) => void; backup?: () => void; showEditor?: boolean;
}) {
  const act = (action: string, method = 'POST') => () => { void run(action, method); };
  return <div className="row-actions">
    {showEditor && <a className="button button-outline small" href={formLink(form.id)}>{t('Редактировать')}</a>}
    {form.state === 'draft' ? <button className="button button-blue small" onClick={act('publish')}>{t('Опубликовать')}</button> : <>
      <Share form={form} update={share} />
      <a className="button button-outline small" href={formLink(form.id) + '/results'}>{t('Результаты')}</a>
      {form.state !== 'closed' && <button className="button button-outline small" onClick={act('close')}>{t('Закрыть приём')}</button>}
      {form.state === 'closed' && (form.autoClosed
        ? <a className="button button-outline small" href={formLink(form.id) + '#form-schedule'}>{tr('Изменить расписание', 'Edit schedule')}</a>
        : <button className="button button-outline small" onClick={act('reopen')}>{t('Возобновить приём')}</button>)}
    </>}
    <button className="button button-outline small" onClick={act('copy')}>{t('Копировать')}</button>
    {backup && <button className="button button-outline small" onClick={backup}>{t('Скачать копию')}</button>}
    {(form.state === 'draft' || form.state === 'closed' && form.type === 'test') &&
      <button className="button button-outline small" onClick={() => {
        if (confirm(t(form.state === 'draft' ? 'Удалить черновик?' : 'Удалить завершённый тест?'))) void run(form.state === 'draft' ? '' : 'closed', 'DELETE');
      }}>{t(form.state === 'draft' ? 'Удалить черновик' : 'Удалить завершённый тест')}</button>}
  </div>;
}

export function Dashboard() {
  const session = useSession();
  const [loadedForms, setForms] = useState<Form[]>();
  const [error, setError] = useState('');
  const [filter, setFilter] = useState({ query: '', type: '', state: '' });
  const refresh = () => {
    setError('');
    return api<{ forms: Form[] }>('/api/forms').then(data => setForms(data.forms)).catch(issue => setError(message(issue)));
  };
  useEffect(() => { void refresh(); }, []);
  const forms = loadedForms ?? [];
  const filtered = forms.filter(form => form.title.toLocaleLowerCase().includes(filter.query.trim().toLocaleLowerCase()) &&
    (!filter.type || form.type === filter.type) && (!filter.state || form.state === filter.state));
  async function restore(file: File) {
    try {
      if (file.size > 1_000_000) throw Error(t('Запрос слишком большой.'));
      const backup = JSON.parse(await file.text());
      if (backup?.format !== 'qvorika-form-v1' || !Array.isArray(backup.form?.questions)) throw Error(t('Проверьте файл резервной копии.'));
      if (!confirm(t('Восстановить форму как отдельный приватный черновик?'))) return;
      const { id } = await api<{ id: string }>('/api/forms', 'POST', { ...backup.form, visibility: 'private', invitationCode: crypto.randomUUID().slice(0, 12) });
      location.assign(formLink(id));
    } catch (issue) { setError(message(issue)); }
  }
  const mutate = (form: Form): Mutate => async (action, method = 'POST') => {
    try {
      const data = await api<{ id?: string }>(endpoint(form.id) + (action ? '/' + action : ''), method);
      if (action === 'copy' && data.id) location.assign(formLink(data.id)); else await refresh();
    } catch (issue) { setError(message(issue)); }
  };
  const totals = [
    { glyph: 'box', name: 'Формы', value: forms.length },
    { glyph: 'bolt', name: 'Активные', value: forms.filter(form => form.state === 'published').length },
    { glyph: 'bar', name: 'Ответы', value: forms.reduce((sum, form) => sum + form.responses, 0) },
  ];
  return <Frame><div className="forms-dashboard">
    <Home />
    <div className="page-head dashboard-head">
      <h1>{t('Мои формы')}</h1>
      <a className="button button-blue" href="/app/new"><Glyph name="plus" size={18} />{t('Создать форму')}</a>
    </div>
    <div className="summary-grid dashboard-summary" aria-busy={!loadedForms && !error}>
      {totals.map(({ glyph, name, value }) => <div className="summary" key={name}>
        <span className="feature-icon"><Glyph name={glyph} /></span>
        <div><strong>{loadedForms ? value : '—'}</strong><span>{t(name)}</span></div>
      </div>)}
    </div>
    <div className="row-actions dashboard-tools">
      <a className="button button-outline small" href="/app/account">{t('Безопасность аккаунта')}</a>
      {session.serviceStaff && <a className="button button-outline small" href="/app/staff">{t('Служебная панель')}</a>}
      <label className="button button-outline small">{t('Восстановить из файла')}<input className="sr-only" type="file" accept=".json,application/json"
        onChange={event => {
          const input = event.currentTarget;
          if (input.files?.[0]) void restore(input.files[0]);
          input.value = '';
        }} /></label>
    </div>
    {forms.length > 0 && <div className="form-filters">
      <label>{t('Поиск форм')}<input type="search" placeholder={t('По названию')} value={filter.query} onChange={event => setFilter({ ...filter, query: event.target.value })} /></label>
      <label>{t('Тип')}<select value={filter.type} onChange={event => setFilter({ ...filter, type: event.target.value })}>
        <option value="">{t('Все типы')}</option><option value="test">{t('Тест')}</option><option value="poll">{t('Опрос')}</option></select></label>
      <label>{t('Статус')}<select value={filter.state} onChange={event => setFilter({ ...filter, state: event.target.value })}>
        <option value="">{t('Все статусы')}</option>{(['draft', 'published', 'closed', 'scheduled'] as const).map(state =>
          <option value={state} key={state}>{formState(state)}</option>)}</select></label>
    </div>}
    <Notice error>{error}</Notice>
    {!loadedForms && (error
      ? <button className="button button-outline small" type="button" onClick={() => void refresh()}>{tr('Повторить загрузку', 'Retry loading')}</button>
      : <p className="muted" role="status">{tr('Загружаем формы…', 'Loading forms…')}</p>)}
    {filtered.length > 0 && <div className="form-list">
      {filtered.map(form => <article className="card form-row" key={form.id}>
        <div className="row-top">
          <div><span className="eyebrow">{label(form.type)}</span><h2><a href={formLink(form.id)}>{form.title}</a></h2></div>
          <div className="status-pills">
            <span className={'pill ' + form.state}>{formState(form.state)}</span>
            <span className="pill access-pill">{tr(form.visibility === 'public' ? 'Публичная' : 'Приватная', form.visibility === 'public' ? 'Public' : 'Private')}</span>
          </div>
        </div>
        <p className="muted">{t('Вопросов:')} {form.questionCount} · {t('Ответов:')} {form.responses}</p>
        <Actions form={form} run={mutate(form)} share={() => { void refresh(); }} showEditor />
      </article>)}
    </div>}
    {loadedForms && !filtered.length && <section className="card dashboard-empty" role="status">
      <span className="feature-icon"><Glyph name="box" size={23} /></span>
      <h2>{t(forms.length ? 'Формы не найдены.' : 'Здесь появятся ваши формы')}</h2>
      {forms.length
        ? <button className="button button-outline small" type="button" onClick={() => setFilter({ query: '', type: '', state: '' })}>
          {tr('Сбросить фильтры', 'Clear filters')}</button>
        : <p>{tr('Создайте тест или опрос, чтобы поделиться им и собирать ответы.', 'Create a quiz or poll to share it and collect responses.')}</p>}
    </section>}
  </div></Frame>;
}

type AIStatus = { available: boolean; models: string[] };
const AI_NAMES: Record<string, string> = { auto: 'Автовыбор бесплатной модели', gemini: 'Gemini 3.6 Flash',
  groq: 'Groq · Qwen 3.8 27B', openai: 'OpenAI · GPT-5.4 mini · Платный API' };

function AccessSelect() {
  return <label>{t('Доступ участников')}<select name="visibility" defaultValue="private">
    <option value="private">{tr('Приватная — ссылка и код', 'Private — link and code')}</option>
    <option value="public">{tr('Публичная — по ссылке и в каталоге', 'Public — link and catalog')}</option>
  </select></label>;
}

function AiDraftDialog({ disabled }: { disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<Form['type']>('test');
  const [models, setModels] = useState<string[]>();
  const [style, setStyle] = useState('single');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const modelOptions = Object.entries(AI_NAMES).filter(([id]) => models?.includes(id));
  const styles: Kind[] = type === 'test' ? ['single', 'multi', 'order', 'match'] : ['single', 'multi', 'scale', 'text'];
  async function loadModels() {
    setModels(undefined);
    setLoadError('');
    try { setModels((await api<AIStatus>('/api/forms/ai-status')).models); }
    catch (issue) { setLoadError(message(issue)); }
  }
  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !modelOptions.length) return;
    const input = values(event);
    setBusy(true);
    setError('');
    try {
      const result = await api<{ id: string; photosAdded?: number; photosRequested?: number }>('/api/forms/generate', 'POST', {
        ...input, type, count: Number(input.count), optionCount: input.optionCount ? Number(input.optionCount) : undefined,
        language: document.documentElement.lang, questionStyle: style,
      }, 90000);
      if (result.photosRequested) {
        try { sessionStorage.setItem('proba-photos:' + result.id, JSON.stringify({ found: result.photosAdded, requested: result.photosRequested })); }
        catch { /* The draft is saved even if browser storage is unavailable. */ }
      }
      location.assign(formLink(result.id));
    } catch (issue) {
      setError(message(issue));
      setBusy(false);
    }
  }
  return <>
    <button type="button" className="button button-outline" aria-haspopup="dialog" aria-controls="ai-draft-dialog" disabled={disabled}
      onClick={() => { dialog.current?.showModal(); void loadModels(); }}>
      <Glyph name="bolt" size={18} />{t('Создать с ИИ')}</button>
    <dialog id="ai-draft-dialog" ref={dialog} className="ai-dialog" aria-labelledby="ai-draft-title" aria-describedby="ai-draft-description"
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <header className="ai-dialog-head">
        <span className="feature-icon"><Glyph name="bolt" size={22} /></span>
        <div><h2 id="ai-draft-title">{t('Создать с ИИ')}</h2>
          <p id="ai-draft-description">{tr('ИИ подготовит черновик. Вопросы можно отредактировать перед публикацией.',
            'AI will prepare a draft. You can edit the questions before publishing.')}</p></div>
        <button type="button" className="icon-button ai-close" aria-label={tr('Закрыть окно', 'Close dialog')} disabled={busy}
          onClick={() => dialog.current?.close()}><Glyph name="close" size={18} /></button>
      </header>
      <form className="ai-dialog-form" onSubmit={generate}>
        <fieldset className="ai-dialog-fields" disabled={busy}>
          <label className="ai-topic">{t('Тема')}<textarea name="topic" required minLength={5} maxLength={800} rows={3}
            autoFocus placeholder={tr('Например, строение Солнечной системы для 5 класса', 'For example, the Solar System for fifth graders')} /></label>
          <label className="ai-compact">{t('Тип формы')}<select value={type} onChange={event => { setType(event.target.value as Form['type']); setStyle('single'); }}>
            <option value="test">{label('test')}</option><option value="poll">{label('poll')}</option>
          </select></label>
          <label className="ai-compact">{t('Вопросов')}<input name="count" type="number" min={3} max={10} defaultValue={5} required /></label>
          <label>{t('Тип заданий')}<select value={style} onChange={event => setStyle(event.target.value)}>
            {styles.map(kind => <option value={kind} key={kind}>{t(kinds[kind])}</option>)}
            <option value="mixed">{t('Смешанный набор')}</option></select></label>
          {style !== 'scale' && style !== 'text' && <label>{t('Вариантов в каждом вопросе')}<select name="optionCount" defaultValue="4">
            {[2, 3, 4, 5, 6].map(value => <option key={value}>{value}</option>)}</select></label>}
          <label>{t('Фото')}<select name="photos"><option value="none">{t('Без фото')}</option><option value="cover">{t('Только обложка')}</option>
            <option value="questions">{t('Обложка и фото к вопросам')}</option>{['single', 'multi', 'mixed'].includes(style) &&
              <option value="choices">{t('Обложка и фото к вариантам')}</option>}</select></label>
          <AccessSelect />
          {modelOptions.length > 0 && <label className="ai-model">{t('Модель')}<select name="model" required>
            {modelOptions.map(([id, name]) => <option value={id} key={id}>{t(name)}</option>)}
          </select></label>}
        </fieldset>
        <p className="muted ai-privacy">{tr('Тема передаётся поставщику выбранной модели. Не вводите персональные данные.',
          'The topic is sent to the selected provider. Do not enter personal data.')}</p>
        <Notice>{!models && !loadError && tr('Проверяем доступные модели…', 'Checking available models…')}</Notice>
        <Notice>{models && !modelOptions.length && t('Чтобы включить ИИ, владельцу сайта нужно подключить ключ модели.')}</Notice>
        <Notice error>{loadError || error}</Notice>
        {loadError && <button className="button button-outline small" type="button" onClick={() => void loadModels()}>
          {tr('Повторить загрузку', 'Retry loading')}</button>}
        <div className="dialog-actions ai-dialog-actions">
          <button type="button" className="button button-outline" disabled={busy} onClick={() => dialog.current?.close()}>{t('Закрыть')}</button>
          <button type="submit" className="button button-blue" disabled={busy || !modelOptions.length}>{t('Создать черновик')}</button>
        </div>
        <Notice>{busy && t('Готовим вопросы…')}</Notice>
      </form>
    </dialog>
  </>;
}

export function NewForm() {
  const [type, setType] = useState<Form['type']>('test');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const input = values(event);
    setBusy(true);
    setError('');
    try {
      const { id } = await api<{ id: string }>('/api/forms', 'POST', { type, title: input.title, questions: [],
        visibility: input.visibility, duration: 180, showResults: true, isAnonymous: true });
      location.assign(formLink(id));
    } catch (issue) { setError(message(issue)); setBusy(false); }
  }
  return <Frame layout="create"><Home href="/app">{t('Назад к формам')}</Home>
    <div className="page-head create-head">
      <div><h1>{t('Новая форма')}</h1><p>{tr('Выберите, как участники будут отвечать.', 'Choose how participants will answer.')}</p></div>
      <AiDraftDialog disabled={busy} />
    </div>
    <form className="card create-form" onSubmit={onSubmit}>
      <fieldset className="type-picker" disabled={busy}><legend>{t('Тип формы')}</legend>
        {(['test', 'poll'] as const).map(value => <label className="type-card" key={value}>
          <input type="radio" name="type" value={value} checked={type === value} onChange={() => setType(value)} />
          <span className="feature-icon"><Glyph name={value === 'test' ? 'check' : 'bar'} /></span><strong>{label(value)}</strong>
          <span>{value === 'test' ? tr('Проверка ответов, баллы и таймер.', 'Grading, points and a timer.')
            : tr('Голоса по вариантам и сводка ответов.', 'Votes by option and a response summary.')}</span>
        </label>)}
      </fieldset>
      <label>{t('Название')}<input name="title" placeholder={tr('Например, Солнечная система', 'For example, the Solar System')} required maxLength={140} /></label>
      <AccessSelect />
      <Notice error>{error}</Notice>
      <button className="button button-blue" type="submit" disabled={busy}>{t('Создать черновик')}</button>
    </form>
  </Frame>;
}

function dateInput(stamp?: number | null) {
  if (stamp == null) return '';
  const value = new Date(stamp);
  return new Date(stamp - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const timeValue = (value: string) => value ? new Date(value).getTime() : null;

function QuestionEditor({ type, question: q, all, index, change, move, remove }: {
  type: Form['type']; question: Question; all: Question[]; index: number;
  change: (question: Question) => void; move: (steps: number) => void; remove: () => void;
}) {
  const edit = (value: Partial<Question>) => change({ ...q, ...value });
  const changeItems = (items: Item[]) => edit({ items, correct: items.some(item => item.id === q.correct) ? q.correct : '',
    correctIds: q.correctIds?.filter(id => items.some(item => item.id === id)) });
  const choices = !noItems(q.kind);
  const match = q.kind === 'match';
  return <section className="card question-edit">
    <div className="question-edit-head"><h3>{t('Вопрос')} {index + 1}</h3>
      <div className="row-actions">
        <button type="button" className="button button-outline small" aria-label={tr('Переместить вопрос вверх', 'Move question up')} disabled={!index} onClick={() => move(-1)}>↑</button>
        <button type="button" className="button button-outline small" aria-label={tr('Переместить вопрос вниз', 'Move question down')} disabled={index >= all.length - 1} onClick={() => move(1)}>↓</button>
        <button type="button" className="button button-outline small" onClick={remove}>{t('Удалить вопрос')}</button>
      </div>
    </div>
    <label>{t('Вопрос')}<textarea required maxLength={600} value={q.text} onChange={event => edit({ text: event.target.value })} /></label>
    <label>{t('Формат')}<select value={q.kind} onChange={event => change({
      ...emptyQuestion(event.target.value as Kind, q.id), text: q.text, points: q.points, condition: q.condition,
      image: q.image, imageCredit: q.imageCredit, explanation: q.explanation, required: q.required, pageBreak: q.pageBreak,
    })}>
      {questionTypes(type).map(kind => <option key={kind} value={kind}>{t(kinds[kind])}</option>)}</select></label>
    <ImageField source={q.image} name={t('Добавить фото к вопросу')} size={800} maximum={150000} update={image => edit({ image, imageCredit: undefined })} />
    {type === 'test' && <><label>{t('Баллы')}<input type="number" min={1} max={100} value={q.points}
      onChange={event => edit({ points: Number(event.target.value) })} /></label>
      {['order', 'match'].includes(q.kind) && <label><input type="checkbox" checked={q.partial ?? false} onChange={event => edit({ partial: event.target.checked })} /> {t('Частичный балл')}</label>}
      <label>{t('Пояснение')}<textarea maxLength={1000} value={q.explanation ?? ''} onChange={event => edit({ explanation: event.target.value })} /></label></>}
    {['number', 'short', 'blanks'].includes(q.kind) && <label>{t('Ключ ответа')}<textarea maxLength={2000}
      placeholder={q.kind === 'number' ? tr('Например, 3,5', 'For example, 3.5')
        : q.kind === 'blanks' ? tr('Ключи по одному на строку', 'One key per line')
        : tr('Варианты ответа через |', 'Separate accepted answers with |')}
      value={q.answerKey ?? ''} onChange={event => edit({ answerKey: event.target.value })} /></label>}
    {q.kind === 'order' && <p className="muted">{tr('Запиши варианты в правильном порядке.', 'Enter the options in the correct order.')}</p>}
    {choices && <div className="grid gap-2">{q.items.map((item, itemIndex) => {
      const editItem = (value: Partial<Item>) => changeItems(q.items.map(entry => entry.id === item.id ? { ...entry, ...value } : entry));
      return <div className="edit-choice" key={item.id}>
        <label>{t('Вариант')} {itemIndex + 1}<input value={item.text} maxLength={500} onChange={event => editItem({ text: event.target.value })} /></label>
        {match && <label>{t('Пара')} {itemIndex + 1}<input value={q.pairs[itemIndex]?.text ?? ''} maxLength={500} onChange={event =>
          edit({ pairs: q.pairs.map((entry, pairIndex) => pairIndex === itemIndex ? { ...entry, text: event.target.value } : entry) })} /></label>}
        {['single', 'multi'].includes(q.kind) && <ImageField source={item.image} name={t('Фото варианта')} size={600} maximum={100000}
          update={image => editItem({ image, imageCredit: undefined })} />}
        {type === 'test' && q.kind === 'single' && <label><input type="radio" name={'key-' + q.id} checked={q.correct === item.id}
          onChange={() => edit({ correct: item.id })} /> {t('Правильный ответ')}</label>}
        {type === 'test' && q.kind === 'multi' && <label><input type="checkbox" checked={q.correctIds?.includes(item.id) ?? false}
          onChange={event => edit({ correctIds: event.target.checked ? [...(q.correctIds ?? []), item.id] : (q.correctIds ?? []).filter(id => id !== item.id) })} /> {t('Правильный ответ')}</label>}
        <button type="button" className="button button-outline small" onClick={() => match
          ? edit({ items: q.items.filter(entry => entry.id !== item.id), pairs: q.pairs.filter((_, pairIndex) => pairIndex !== itemIndex) })
          : changeItems(q.items.filter(entry => entry.id !== item.id))}>{t('Удалить')}</button>
      </div>;
    })}<button type="button" className="button button-outline small" disabled={q.items.length >= 12} onClick={() =>
      edit({ items: [...q.items, blankItem()], ...(match ? { pairs: [...q.pairs, blankItem()] } : {}) })}>{t('Добавить вариант')}</button></div>}
    {type === 'poll' && <>
      {q.kind === 'scale' && <div className="row-actions">
        <label>{t('От')}<select value={q.scaleMin ?? 1} onChange={event => edit({ scaleMin: Number(event.target.value) })}><option>0</option><option>1</option></select></label>
        <label>{t('До')}<input type="number" min={2} max={10} value={q.scaleMax ?? 5} onChange={event => edit({ scaleMax: Number(event.target.value) })} /></label></div>}
      {['single', 'multi'].includes(q.kind) && <label><input type="checkbox" checked={q.allowOther ?? false} onChange={event => edit({ allowOther: event.target.checked })} /> {t('Другое')}</label>}
      {q.kind === 'multi' && <label>{t('Лимит выбора')}<input type="number" min={0} max={q.items.length + Number(!!q.allowOther)} value={q.maxChoices ?? 0}
        onChange={event => edit({ maxChoices: Number(event.target.value) })} /></label>}
      <label><input type="checkbox" checked={q.required ?? true} onChange={event => edit({ required: event.target.checked })} /> {t('Обязательный вопрос')}</label>
      {index > 0 && <label><input type="checkbox" checked={q.pageBreak ?? false} onChange={event => edit({ pageBreak: event.target.checked })} /> {t('Начать новую страницу')}</label>}
    </>}
    {index > 0 && <label>{t('Показать при ответе')}<select value={q.condition ?? ''} onChange={event => edit({ condition: event.target.value })}>
      <option value="">{t('Всегда')}</option>{all.slice(0, index).filter(parent => parent.kind === 'single')
        .flatMap(parent => parent.items.map(item => <option value={parent.id + ':' + item.id} key={parent.id + item.id}>{parent.text} · {item.text}</option>))}</select></label>}
  </section>;
}

type EditorFlag = 'isAnonymous' | 'showResults';
type FlagChange = { value: boolean };
type PendingFlags = Partial<Record<EditorFlag, FlagChange>>;

export function Editor({ id }: { id: string }) {
  const [form, setForm] = useState<Form>();
  const [original, setOriginal] = useState<Form>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState(false);
  const [pendingFlags, setPendingFlags] = useState<PendingFlags>({});
  const [flagError, setFlagError] = useState('');
  const [flagsSaved, setFlagsSaved] = useState(false);
  const flagQueue = useRef(Promise.resolve());
  const savingFlags = Boolean(pendingFlags.isAnonymous || pendingFlags.showResults);
  const [access, setAccess] = useState({ mode: 'private', code: '' });
  useEffect(() => { void refresh(); }, [id]);
  async function refresh() {
    try {
      const loaded = await api<Form>(endpoint(id));
      setForm(loaded); setOriginal(loaded); setAccess({ mode: loaded.visibility, code: loaded.invitationCode ?? '' });
      const key = 'proba-photos:' + id;
      const stored = sessionStorage.getItem(key);
      if (stored) {
        const added = JSON.parse(stored);
        setNotice(tr('Фото добавлено', 'Images added') + ' ' + added.found + ' / ' + added.requested);
        sessionStorage.removeItem(key);
      }
    } catch (issue) { setError(message(issue)); }
  }
  const edit = (change: Partial<Form>) => setForm(current => current ? { ...current, ...change } : current);
  function changeQuestion(value: Question) {
    if (!form) return;
    const availableConditions = new Set(value.kind === 'single' ? value.items.map(item => value.id + ':' + item.id) : []);
    edit({ questions: form.questions.map(question => {
      if (question.id === value.id) return value;
      if (question.condition?.startsWith(value.id + ':') && !availableConditions.has(question.condition)) {
        return { ...question, condition: '' };
      }
      return question;
    }) });
  }
  function updateFlag(key: EditorFlag, value: boolean) {
    const change = { value };
    const operation = key === 'isAnonymous' ? 'anonymity' : 'result-visibility';
    setPendingFlags(current => ({ ...current, [key]: change }));
    setFlagError('');
    setFlagsSaved(false);
    flagQueue.current = flagQueue.current.then(async () => {
      try {
        const result = await api<Form>(endpoint(id) + '/' + operation, 'POST', { [key]: value });
        const patch = key === 'isAnonymous'
          ? { isAnonymous: result.isAnonymous, ...(result.isAnonymous ? { accountLimit: false } : {}) }
          : { showResults: result.showResults };
        edit(patch);
        setOriginal(current => current ? { ...current, ...patch } : current);
        setFlagsSaved(true);
      } catch (issue) { setFlagError(message(issue)); }
      finally {
        setPendingFlags(current => current[key] === change ? { ...current, [key]: undefined } : current);
      }
    });
  }
  const merge = (value: Form) => {
    setOriginal(current => current ? { ...current, ...value } : current);
    edit(value);
    setAccess({ mode: value.visibility, code: value.invitationCode ?? '' });
  };
  const action: Mutate = async (operation, method = 'POST', data) => {
    if (busy || acting || savingFlags) return;
    setActing(true);
    setError('');
    try {
      if (operation === 'publish' && form && JSON.stringify(form) !== JSON.stringify(original)) {
        if (!await saveContent()) return;
      }
      const result = await api<Form>(endpoint(id) + (operation ? '/' + operation : ''), method, data);
      if (method === 'DELETE') location.assign('/app');
      else if (operation === 'copy') location.assign(formLink(result.id));
      else {
        merge(result);
        if (operation === 'schedule') setNotice(tr('Расписание сохранено', 'Schedule saved'));
      }
    } catch (issue) { setError(message(issue)); }
    finally { setActing(false); }
  };
  const saveContent = async () => {
    if (!form || busy || savingFlags) return false;
    setBusy(true); setError('');
    try {
      const result = await api<{ revision: number }>(endpoint(id), 'PUT', form);
      const saved = { ...form, revision: result.revision };
      setForm(saved); setOriginal(saved); setNotice(t('Изменения сохранены'));
      return true;
    } catch (issue) { setError(message(issue)); return false; }
    finally { setBusy(false); }
  };
  if (!form) return <Frame><Home href="/app">{t('Назад к формам')}</Home><Notice error>{error}</Notice></Frame>;
  function backup() {
    if (!form) return;
    const { type, title, questions, duration, isAnonymous, showResults, training, cover, coverCredit, opensAt, closesAt,
      responseLimit, attemptLimit, accountLimit, shuffleOptions, shuffleQuestions } = form;
    download('qvorika-form.json', JSON.stringify({ format: 'qvorika-form-v1', form: { type, title, questions, duration, isAnonymous,
      showResults, training, cover, coverCredit, opensAt, closesAt, responseLimit, attemptLimit, accountLimit, shuffleOptions, shuffleQuestions } }, null, 2), 'application/json');
  }
  return <Frame layout="editor">
    <Home href="/app">{t('Назад к формам')}</Home>
    <div className="page-head"><h1>{form.title}</h1><span className={'pill ' + form.state}>{formState(form.state)}</span></div>
    <fieldset className="editor-toolbar" disabled={savingFlags || busy || acting}>
      <Actions form={form} run={action} share={merge} backup={backup} />
    </fieldset>
    {form.moderated && <Notice>{form.moderationReason} <a href={'/feedback?appeal=' + encodeURIComponent(id)}>{t('Попросить пересмотр')}</a></Notice>}
    <fieldset className="card form-flags" disabled={busy || acting} aria-label={tr('Настройки прохождения', 'Participation settings')}>
      <label><input type="checkbox" checked={pendingFlags.isAnonymous?.value ?? form.isAnonymous}
        onChange={event => updateFlag('isAnonymous', event.currentTarget.checked)} /> {t('Анонимное прохождение')}</label>
      <label><input type="checkbox" checked={pendingFlags.showResults?.value ?? form.showResults}
        onChange={event => updateFlag('showResults', event.currentTarget.checked)} /> {t('Показывать результаты участникам после прохождения')}</label>
      <Notice error>{flagError}</Notice>
      <Notice>{savingFlags ? tr('Сохраняем настройки…', 'Saving settings…')
        : flagsSaved && !flagError && tr('Настройки сохранены', 'Settings saved')}</Notice>
    </fieldset>
    <details className="card editor-access">
      <summary>{tr('Настроить доступ', 'Access settings')}</summary>
    <form onSubmit={event => {
      event.preventDefault(); void action('access', 'POST', { visibility: access.mode, ...(access.mode === 'private' ? { invitationCode: access.code } : {}) });
    }}><label>{t('Доступ участников')}<select value={access.mode} onChange={event => setAccess({ ...access, mode: event.target.value })}>
      <option value="private">{tr('Приватная — ссылка и код', 'Private — link and code')}</option>
      <option value="public">{tr('Публичная — по ссылке и в каталоге', 'Public — link and catalog')}</option></select></label>
      {access.mode === 'private' && <label>{t('Код доступа')}<input required maxLength={64} value={access.code} onChange={event => setAccess({ ...access, code: event.target.value })} /></label>}
      <button className="button button-outline" disabled={savingFlags || busy || acting}>{t('Сохранить доступ')}</button></form>
    </details>
    <Notice error>{error}</Notice><Notice>{notice}</Notice>
    {form.autoClosed && <Notice>{tr('Приём закрыт автоматически. Чтобы открыть его снова, измените дату закрытия или лимит ответов.',
      'Responses closed automatically. To reopen the form, change the closing date or response limit.')}</Notice>}
    {form.editLocked && <Notice>{t('Форму уже начали проходить. Создайте копию для редактирования.')}</Notice>}
    <form onSubmit={event => { event.preventDefault(); void saveContent(); }} className="editor-content">
      <fieldset disabled={form.editLocked || busy || acting} className="card grid gap-4">
        <h2>{t('Настройки формы')}</h2>
        <label>{t('Название')}<input value={form.title} maxLength={140} required onChange={event => edit({ title: event.target.value })} /></label>
        <ImageField source={form.cover} name={t('Фото обложки')} size={720} maximum={26000} update={cover => edit({ cover, coverCredit: undefined })} />
        <label>{t('Тип')}<select value={form.type} onChange={event => {
          const type = event.target.value as Form['type'];
          if (!form.questions.length || confirm(t('Смена типа сбросит список вопросов. Продолжить?'))) edit({ type, duration: type === 'test' ? 180 : null, questions: [] });
        }}><option value="test">{t('Тест')}</option><option value="poll">{t('Опрос')}</option></select></label>
        {form.type === 'test' && <><label>{t('Время, сек.')}<input type="number" min={1} max={10800} value={form.duration ?? 180}
          onChange={event => edit({ duration: Number(event.target.value) })} /></label>
          <label><input type="checkbox" checked={form.training ?? false} onChange={event => edit({ training: event.target.checked })} /> {t('Режим тренировки')}</label></>}
        <label>{t('Открытие')}<input type="datetime-local" value={dateInput(form.opensAt)} onChange={event => edit({ opensAt: timeValue(event.target.value) })} /></label>
        {form.type === 'poll' && <><label id={form.editLocked ? undefined : 'form-schedule'}>{t('Закрытие')}<input type="datetime-local" value={dateInput(form.closesAt)}
          onChange={event => edit({ closesAt: timeValue(event.target.value) })} /></label>
          <label>{t('Лимит ответов')}<input type="number" min={0} max={1000000} value={form.responseLimit ?? 0}
            onChange={event => edit({ responseLimit: Number(event.target.value) })} /></label></>}
        <label>{t('Лимит попыток')}<input type="number" min={0} max={100} value={form.attemptLimit ?? 0} onChange={event => edit({ attemptLimit: Number(event.target.value) })} /></label>
        <label><input type="checkbox" checked={form.accountLimit ?? false} disabled={(pendingFlags.isAnonymous?.value ?? form.isAnonymous) || !form.attemptLimit || savingFlags}
          onChange={event => edit({ accountLimit: event.target.checked })} /> {t('Считать попытки по аккаунту')}</label>
        <label><input type="checkbox" checked={form.shuffleOptions ?? false} onChange={event => edit({ shuffleOptions: event.target.checked })} /> {t('Перемешивать варианты')}</label>
        <label><input type="checkbox" checked={form.shuffleQuestions ?? false} onChange={event => edit({ shuffleQuestions: event.target.checked })} /> {t('Перемешивать вопросы')}</label>
      </fieldset>
      <fieldset disabled={form.editLocked || busy || acting} className="editor-questions">
        {form.questions.map((question, index) => <QuestionEditor key={question.id} type={form.type} question={question} all={form.questions} index={index}
          change={changeQuestion}
          move={steps => { const next = form.questions.slice(); const target = index + steps;
            [next[index], next[target]] = [next[target], next[index]]; edit({ questions: next }); }}
          remove={() => edit({ questions: form.questions.filter(q => q.id !== question.id)
            .map(q => q.condition?.startsWith(question.id + ':') ? { ...q, condition: '' } : q) })} />)}
        <div className="row-actions form-submit"><button type="button" className="button button-outline" disabled={form.questions.length >= 50}
          onClick={() => edit({ questions: [...form.questions, emptyQuestion('single')] })}>{t('Добавить вопрос')}</button>
          <button type="submit" className="button button-blue" disabled={savingFlags}>{t('Сохранить')}</button></div>
      </fieldset>
    </form>
    {form.editLocked && form.type === 'poll' && <form className="card schedule-editor" id="form-schedule" onSubmit={event => {
      event.preventDefault(); const data = values(event);
      void action('schedule', 'POST', { opensAt: timeValue(String(data.opensAt)), closesAt: timeValue(String(data.closesAt)), responseLimit: Number(data.responseLimit) });
    }}><h2>{tr('Расписание и лимит ответов', 'Schedule and response limit')}</h2>
      <label>{t('Открытие')}<input type="datetime-local" name="opensAt" defaultValue={dateInput(form.opensAt)} /></label>
      <label>{t('Закрытие')}<input type="datetime-local" name="closesAt" defaultValue={dateInput(form.closesAt)} /></label>
      <label>{t('Лимит ответов')}<input type="number" name="responseLimit" min={0} max={1000000} defaultValue={form.responseLimit ?? 0} /></label>
      <button className="button button-blue" disabled={savingFlags || busy || acting}>{t('Сохранить расписание')}</button></form>}
  </Frame>;
}

type Stats = { total: number; results: { id: string; submitted: number; participant: string; score: number; max: number;
  feedback: { text: string; points: number; max: number; answer: string; skipped?: boolean }[] }[];
  responses?: { submitted: number; participant: string; answers: string[] }[];
  questions: { text: string; answered: number; correct: number; items: { text: string; count: number }[] }[] };

export function Results({ id }: { id: string }) {
  const [form, setForm] = useState<Form>();
  const [stats, setStats] = useState<Stats>();
  const [error, setError] = useState('');
  const [sound, setSound] = useState(false);
  const previous = useRef<number | null>(null);
  const player = useRef<ReturnType<typeof completionSound> | null>(null);
  function refresh() {
    Promise.all([api<Form>(endpoint(id)), api<Stats>(endpoint(id) + '/stats')]).then(([form, stats]) => {
      previous.current = stats.total; setForm(form); setStats(stats);
    }).catch(issue => setError(message(issue)));
  }
  useEffect(refresh, [id]);
  useEffect(() => {
    if (!sound || form?.type !== 'test') return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void api<{ total: number }>(endpoint(id) + '/activity').then(({ total }) => {
        if (previous.current !== null && total > previous.current) {
          previous.current = total;
          void player.current?.play();
          refresh();
        }
      }).catch(() => {});
    }, 3500);
    return () => clearInterval(timer);
  }, [sound, id, form?.type]);
  function exportResults() {
    if (!stats || !form) return;
    const cell = (value: unknown) => {
      const string = String(value ?? '');
      return '"' + (/^[\s]*[=+@-]/.test(string) ? "'" : '') + string.replaceAll('"', '""') + '"';
    };
    const header = [t('Участник'), t('Дата'), ...(form.type === 'test' ? [t('Баллы'), t('Максимум')] : form.questions.map(q => q.text))];
    const rows = form.type === 'test' ? stats.results.map(row => [row.participant, date(row.submitted), row.score, row.max])
      : (stats.responses ?? []).map(row => [row.participant, date(row.submitted), ...row.answers]);
    download('qvorika-results.csv', '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  return <Frame layout="results"><Home href={formLink(id)}>{t('К форме')}</Home><div className="page-head">
    <div><h1>{t('Результаты')}</h1>{form && <p>{form.title}</p>}</div>
    {stats && <span className="pill">{t('Ответов:')} {stats.total}</span>}
  </div>
    <Notice error>{error}</Notice>
    {stats && form && <>
      <div className="row-actions result-controls"><button className="button button-outline" onClick={refresh}>{t('Обновить')}</button>
        <button className="button button-outline" onClick={exportResults}>{t('Скачать CSV')}</button>
        {form.type === 'test' && <label><input type="checkbox" checked={sound} onChange={event => {
          if (event.target.checked) {
            player.current ??= completionSound();
            void player.current?.prepare();
          }
          setSound(event.target.checked);
        }} /> {t('Звук новых ответов')}</label>}</div>
      <section className="card feedback result-section"><h2>{t('По вопросам')}</h2>{stats.questions.map((q, index) => <article key={index}>
        <h3>{q.text}</h3><p>{t('Ответов:')} {q.answered}{form.type === 'test' && ' · ' + t('Верно') + ': ' + q.correct}</p>
        {q.items.length > 0 && <ul>{q.items.map((item, i) => <li key={i}>{item.text} · {item.count}</li>)}</ul>}</article>)}</section>
      {stats.results.length > 0 && <div className="form-list result-list">{stats.results.map(row => <article className="card" key={row.id}><h2>{row.participant}</h2>
        <p>{date(row.submitted)} · {row.score} / {row.max}</p>
        {row.feedback.map((detail, index) => <div key={index}><h3>{detail.text}</h3><p>{detail.answer}</p>
          {!detail.skipped && <form className="row-actions" onSubmit={async event => {
            event.preventDefault();
            const data = values(event);
            try { await api(endpoint(id) + '/grade', 'POST', { attempt: row.id, question: form.questions[index].id, points: Number(data.points) }); refresh(); }
            catch (issue) { setError(message(issue)); }
          }}><label>{t('Баллы')}<input name="points" type="number" min={0} max={detail.max} step=".01" defaultValue={detail.points} required /></label>
            <button type="submit" className="button button-outline small">{t('Сохранить')}</button></form>}
        </div>)}</article>)}</div>}
      {stats.responses && <section className="card feedback result-section"><h2>{t('Ответы участников')}</h2>{stats.responses.map((row, index) => <article key={index}>
        <h3>{row.participant} · {date(row.submitted)}</h3><ul>{row.answers.map((answer, i) => <li key={i}>{form.questions[i]?.text} · {answer}</li>)}</ul></article>)}</section>}
    </>}
  </Frame>;
}
