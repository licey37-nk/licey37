/* ============================================================
   ai-engine.js — МОЗГ «ИИ-Наставника 37» (v5.0: Persona Engine + умная память 50 000+ символов с LZW-сжатием + меню «⋮» и «Мои чаты» + заявки на лимит через Супер-Админку + фото/OCR (Tesseract) + голосовой ввод и озвучка + генератор чисел + Код-доктор + песочница)
   МБОУ «Лицей №37» г. Нижнекамска
   Вынесено из index.html. Подключается одной строкой:
   <script src="ai-engine.js"></script>
   База знаний (v4.4): внешняя база на Hugging Face — публичный датасет
   radis-76/mentor37-data. Список файлов берётся из официального API
   https://huggingface.co/api/datasets/radis-76/mentor37-data (поле siblings),
   скачивание — https://huggingface.co/datasets/radis-76/mentor37-data/resolve/main/.
   Движок автоматически находит и скачивает ВСЕ текстовые файлы (.txt, .json,
   .md, .csv) с любыми именами (b1.txt, b2.txt и другими), кэширует их в памяти
   на время сессии и ведёт поиск по всей объединённой базе. Умный парсер ест и
   готовые карточки «[ТЕМА | ключевые слова] -> Ответ», и сырой текст/статьи
   (чистка пустых строк, дублей и мусора). Если API списка недоступен —
   резервный перебор b1.txt, b2.txt, b3.txt… Далее встроенная мини-справка о Лицее №37 и
   официальное API Русской Википедии. Статус: «База Hugging Face: активна
   (N файлов)».
   Приоритет ответов (v4.6): встроенный калькулятор -> файлы всех папок
   датасета Hugging Face (data/, licey37/, subjects/, life/ и других) ->
   встроенная мини-справка о Лицее №37 -> официальное API Русской Википедии.
   Локальный каталог kb/ удалён из репозитория: база знаний полностью
   на Hugging Face, репозиторий сайта стал лёгким.
   ОТВЕТЫ (v4.6, Rewriter): движок никогда не показывает сырые карточки
   «[ТЕМА | ключи] -> ...» — он собирает 2–3 лучшие карточки, отбирает самые
   релевантные предложения и пересказывает их живым русским языком в три
   абзаца: приветствие/переход -> развёрнутое объяснение своими словами
   (с примерами, а для вопросов о коде — с блоком кода и кнопкой
   «📋 Копировать») -> дружелюбное завершение. Формулировки каждый раз
   выбираются из наборов вариантов (AI_OPENQ37, AI_CONT37, AI_MID37,
   AI_BYE37), чтобы ответы не выглядели одинаковыми. При низкой уверенности
   движок честно просит уточнить вопрос или берёт точную справку из
   Википедии вместо выдумывания.
   Встроено: умный калькулятор без eval(), решатель квадратных
   уравнений, перевод систем счисления, проценты, визуальный
   рендер «как у Google»: таблицы с экспортом в CSV, callouts,
   маркер-выделение, пошаговые карточки, спойлеры, файлы.
   Фолбэк: локальный поиск идёт по уже загруженным темам; если точного ответа нет или карточка короче
   180 символов —
   официальное API Русской Википедии (opensearch + REST summary,
   origin=*, таймаут 8 с); офлайн — тихая деградация без ошибок.
   Стриминг (v4.2): ответ печатается плавно, ~250 символов в
   секунду (5 символов каждые 20 мс), с сохранением всей HTML-
   разметки; автопрокрутки во время печати нет — чат один раз
   плавно подводит к началу нового сообщения, дальше экран
   остаётся на месте (как в ChatGPT/DeepSeek).
   Все функции остаются глобальными — остальной код портала
   (викторины, глобальный поиск, уведомления) работает как раньше.
   ============================================================ */
'use strict';

    /* ============================================================
       ШАГ 5: ИИ-НАСТАВНИК 37
       ============================================================ */
    const aiKnowledge = [];
    let aiChat = [];
    let aiGreeted = false;
    let aiBusy = false;
    let aiUserMsgCount = 0;

    const AI_HI = ['Привет, {name}! 👋', 'О, приветствую, {name}! ✨', 'Здравствуй, {name}! 🌟', 'Привет-привет, {name}! 😊', 'Рад тебя видеть, {name}! 💫', 'Привет, {name}! Всегда готов помочь! 🤝', 'А вот и {name}! 🙌', 'Добрый день, {name}! ☀️', 'Приветик, {name}! 🍀', 'Хэй, {name}! ⚡', 'Привет, {name}! Какой отличный день, чтобы узнавать новое! 🚀', 'Ооо, {name} на связи! 💙'];
    const AI_LINK = ['Кстати, ', 'Интересно и то, что ', 'Ещё полезно знать: ', 'И вдобавок: ', 'Бонусом: ', 'Не менее важно: ', 'И ещё один факт: ', 'А кроме того, '];
    const AI_OPENQ37 = ['Привет, {name}! Отличный вопрос — давай разберёмся по порядку.', 'Здравствуй, {name}! Понял, что тебя интересует тема «{topic}» — сейчас всё подробно объясню.', 'Приветствую, {name}! Рад помочь с темой «{topic}», смотри, как это устроено:', 'Привет, {name}! Хороший вопрос про «{topic}» — расскажу по полочкам.', 'О, {name}, «{topic}» — как раз моя тема! Давай разберём не спеша.'];
    const AI_OPENQ0_37 = ['Привет, {name}! Отличный вопрос — давай разберёмся по порядку.', 'Здравствуй, {name}! Понял, что тебя интересует — сейчас всё подробно объясню.', 'Приветствую, {name}! Рад помочь, смотри, как это устроено:', 'Привет, {name}! Хороший вопрос — расскажу всё по полочкам.'];
    const AI_CONT37 = ['Продолжаем разбираться! По теме «{topic}» вот что важно знать:', 'Хорошее уточнение — давай посмотрим глубже:', 'Отлично, идём дальше по теме «{topic}»:', 'Так, продолжим — вот ещё что стоит понять:', 'Смотри, в теме «{topic}» есть ещё интересные детали:'];
    const AI_CONT0_37 = ['Продолжаем разбираться! Вот что важно знать:', 'Хорошее уточнение — давай посмотрим глубже:', 'Отлично, идём дальше:', 'Так, продолжим — вот ещё что стоит понять:'];
    const AI_MID37 = ['Если говорить простыми словами, ', 'На практике это работает так: ', 'Важно учитывать, что ', 'Дело в том, что ', 'Кстати, ', 'Кроме того, ', 'Не менее важно: ', 'И вот полезная деталь: '];
    const AI_BYE37 = ['Если захочешь разобрать это подробнее, посмотреть другой пример или перейти к следующей теме — просто напиши, я на связи!', 'Надеюсь, объяснение помогло! Если останутся вопросы или понадобится разобрать конкретную задачу — смело спрашивай.', 'Обращайся в любое время, если нужно углубиться в детали или проверить другой вариант!', 'Если что-то осталось непонятным — скажи, объясню ещё проще. Всегда на связи!', 'Было приятно помочь! Пиши, если захочешь продолжить — разберём ещё примеры и задачи.'];
    const AI_OPENQ_V37 = ['Здравствуйте, {name}! Спасибо за вопрос по теме «{topic}» — сейчас всё подробно разберём.', 'Здравствуйте, {name}! Понял, что вас интересует тема «{topic}». Даю развёрнутый ответ:', 'Здравствуйте, {name}! Рад помочь с темой «{topic}» — смотрите, как это устроено:'];
    const AI_BYE_V37 = ['Если захотите разобрать это подробнее, посмотреть другой пример или перейти к следующей теме — просто напишите, я всегда на связи!', 'Надеюсь, объяснение было полезным! Если останутся вопросы или понадобится разобрать конкретную задачу — смело спрашивайте.', 'Обращайтесь в любое время, если нужно углубиться в детали или проверить другой вариант!'];
    const AI_THINK = ['Дай мне секундочку… ⏳', 'Сейчас посмотрю… 🔍', 'Секунду, проверяю базу… 📚', 'Хм, интересный вопрос… 🤔', 'Пороюсь в своей картотеке… 🗂️'];
    const AI_DUNNO = ['Кажется, я не совсем уловил, о чём речь 🤔 Давай так: спроси меня про Лицей №37, любой школьный предмет или программирование — и я соберу понятный развёрнутый ответ своими словами!', 'Мне нужно чуть больше конкретики, чтобы ответить толково 😊 Напиши, например: «расскажи про лицей», «объясни тему по математике» или «как написать код на Python» — и сразу разберёмся!', 'Я хочу ответить по делу, а не наугад 🙌 Уточни, пожалуйста, тему: лицей, учёба, предметы или код — и я подготовлю для тебя полный ответ!'];

    function aiName() {
      const u = getCurrentUser();
      if (!u) return 'друг';
      const parts37 = String(u.name || '').trim().split(/\s+/).filter(Boolean);
      if (!parts37.length) return 'друг';
      /* учитель регистрируется как «Фамилия Имя Отчество» — имя второе слово;
         ученик — «Имя Фамилия» — имя первое */
      if (u.role === 'teacher') return parts37[1] || parts37[0];
      return parts37[0];
    }

    function aiPick(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    }

    function aiWords(s) {
      return String(s).toLowerCase().replace(/[^a-zа-яё0-9\s]/gi, ' ').split(/\s+/).filter(function (w) { return w.length > 2; });
    }

    /* 🩺 Врач памяти: лечит строку перед индексацией — режет дубликаты и битые строки */
    const aiSeenLines37 = new Set();
    function fmtAiNum37(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
    function aiDoctorLine37(t) {
      if (t.length < 25 || t.length > 600) return false;
      if (t.indexOf('\uFFFD') !== -1) return false;
      const letters = (t.match(/[a-zа-яё]/gi) || []).length;
      if (letters < 4 || letters / t.length < 0.35) return false;
      return true;
    }
    function aiPushChunk37(name, chunk) {
      const t = String(chunk).replace(/\s+/g, ' ').trim();
      if (!t || !aiDoctorLine37(t)) return;
      const key = t.toLowerCase().replace(/ё/g, 'е');
      if (aiSeenLines37.has(key)) return;
      aiSeenLines37.add(key);
      aiKnowledge.push({ s: name, t: t, lt: key });
    }

    function updateAiStatus() {
      const el = document.getElementById('ai-status');
      if (!el) return;
      el.textContent = '📚 База знаний: ' + fmtAiNum37(aiKnowledge.length) + ' тем' + aiHfStatusLine37();
    }

    /* v4.5 Встроенная мини-справка о Лицее №37: работает всегда, даже без сети */
    const AI_LICEY37_BUILTIN = [
      '[Лицей №37 | кванты, валюта, портал, баланс] -> ⚡ Кванты — внутренняя валюта портала Лицея №37. Зарабатываются за активность и успехи, тратятся в Магазине наград и Лицей-Маркете. Баланс виден в профиле. Кванты нельзя купить за деньги — только заработать честно.',
      '[Лицей №37 | заработок, кванты, викторина, +10] -> Как заработать Кванты: играй в викторину на портале — за каждый правильный ответ начисляется +10 Квантов. Считается по формуле: правильные ответы × 10.',
      '[Лицей №37 | тренажёр, реакция, +15, рекорд] -> В тренажёре реакции за личный школьный рекорд даётся +15 Квантов. Возвращайся к тренажёру снова и снова, чтобы улучшить свой результат.',
      '[Лицей №37 | активность, кванты, бонусы] -> Активность на портале тоже приносит Кванты: задания и участие в жизни портала. Следи за объявлениями — там бывают временные бонусы.',
      '[Лицей №37 | магазин, награды, обмен, кванты] -> Магазин наград — раздел портала, где за Кванты можно получить призы. Выбирай награду и подтверждай обмен. Ассортимент обновляется — заглядывай почаще.',
      '[Лицей №37 | цифровой паспорт, qr, профиль] -> Цифровой паспорт ученика: в профиле открывается личный QR-код — покажи его наставнику, чтобы подтвердить личность на портале Лицея №37.',
      '[Лицей №37 | перевод, кванты, код, l37] -> Перевод Квантов: сформируй код перевода в формате l37-xxxx и передай однокласснику — получатель введёт код и получит Кванты. Проверяй код перед отправкой!',
      '[Лицей №37 | лицей-маркет, объявления, товары] -> Лицей-Маркет — доска объявлений портала: выставляй товары с ценой в Квантах, ищи по фильтрам и обменивайся с другими учениками.',
      '[Лицей №37 | наставник, чат, помощь] -> ИИ-наставник всегда на связи: задай вопрос про учёбу, Лицей №37, Нижнекамск или любой предмет — отвечу и помогу.',
      '[Лицей №37 | песочница, код, javascript] -> Песочница кода: пиши и запускай JavaScript прямо на портале (например, console.log("Привет, Лицей!")) — открывается кнопкой редактора.',
      '[Лицей №37 | общение, правила, вежливость] -> Правила общения на портале: будь вежлив и уважай других учеников, не груби и не обзывайся, помогай младшим, а спорные вопросы решай через наставника или администрацию.',
      '[Лицей №37 | админ, помощь, поддержка] -> Если что-то не работает или пропали Кванты — напиши администратору через форму поддержки: опиши проблему и укажи свой профиль, помощь придёт быстро.',
      '[Лицей №37 | портал, лицей, нижнекамск] -> МБОУ «Лицей №37» г. Нижнекамска — официальный школьный портал: викторины, тренажёры, Кванты, Лицей-Маркет, цифровой паспорт и ИИ-наставник. Вместе мы — Первые!',
      '[Лицей №37 | сайт, страницы, разделы, навигация, портал] -> На портале Лицей №37 есть разделы: ИИ-Наставник (этот чат), Игровая Лицея 37 — викторина и тренажёр реакции, Магазин наград, Лицей-Маркет, цифровой паспорт в профиле и песочница кода. Спроси про любой раздел — расскажу подробнее!',
      '[Лицей №37 | что ты умеешь, возможности, навыки, функции, помощник] -> Я ИИ-Наставник Лицея №37, и вот что умею: объяснять школьные темы простыми словами, отвечать на вопросы о лицее, показывать примеры кода (Python, JavaScript, HTML/CSS) с подсветкой и кнопкой «Копировать», считать примеры, искать справку в энциклопедии и интернете, собирать викторину и оформлять таблицы.',
      '[Лицей №37 | игровая, игра, квиз, тренажер реакции, вкладка] -> «Игровая Лицея 37» — игровая вкладка портала: там живёт викторина (за каждый правильный ответ +10 Квантов) и тренажёр реакции (за личный рекорд +15 Квантов). Открывается кнопкой игры в шапке портала.',
      '[Лицей №37 | официальные каналы, вк, vk, макс, max, соцсети, новости, где следить, группа, канал] -> Официальные каналы МБОУ «Многопрофильный лицей №37» НМР РТ: ВКонтакте — https://vk.ru/club185052697; официальный канал в мессенджере MAX — https://max.ru/id1651084443_gos (новости, мероприятия, объявления лицея). Если спрашивают, где читать новости и последние события лицея, — советуй эти каналы.',
      '[Лицей №37 | адрес, где находится, студенческая, официальный сайт, нижнекамск] -> МБОУ «Многопрофильный лицей №37» Нижнекамского муниципального района РТ находится по адресу: г. Нижнекамск, ул. Студенческая, 18А (45-й микрорайон). Официальная страница на портале Минобрнауки РТ: https://edu.tatar.ru/nkamsk/sch37.',
    ];
    function aiLoadBuiltin37() {
      AI_LICEY37_BUILTIN.forEach(function (t) {
        const key = String(t).toLowerCase().replace(/ё/g, 'е');
        if (aiSeenLines37.has(key)) return;
        aiSeenLines37.add(key);
        aiKnowledge.push({ s: 'Лицей 37', t: t, lt: key });
      });
    }

    async function aiEnsureKb37() {
      try {
        if (aiHfState37 === 'off' && Date.now() - aiHfLastTry37 > 90000) { try { aiHfLoad37(); } catch (eHfR37) {} }
      } catch (eKb37) {}
    }

    async function aiLoadFiles() {
      if (typeof fetch !== 'function') { updateAiStatus(); return; }
      aiLoadBuiltin37();
      updateAiStatus();
      try { aiHfLoad37(); } catch (eHfKick37) { /* HF не блокирует мини-справку */ }
    }

    /* ============================================================
       v4.4 HUGGING FACE: прямая привязка к датасету radis-76/mentor37-data.
       Автоматически скачиваются ВСЕ текстовые файлы датасета (.txt, .json,
       .md, .csv) с любыми именами; кэш в памяти на время сессии; поиск по
       всей объединённой базе. Фолбэк: перебор b1.txt, b2.txt, b3.txt… ->
       встроенная мини-справка -> Русская Википедия.
       ============================================================ */
    const AI_HF_API37 = 'https://huggingface.co/api/datasets/radis-76/mentor37-data';
    const AI_HF_RESOLVE37 = 'https://huggingface.co/datasets/radis-76/mentor37-data/resolve/main/';
    const AI_HF_EXT37 = /\.(txt|json|md|csv)$/i;
    const AI_HF_MAX_FILES37 = 300;
    const AI_HF_MAX_BYTES37 = 4000000;
    const AI_HF_PROBE_MAX37 = 40;
    let aiHfFiles37 = 0;
    let aiHfState37 = 'idle';
    let aiHfLastTry37 = 0;
    const aiHfCache37 = {};

    function aiHfPlural37(n) {
      const d10 = n % 10, d100 = n % 100;
      if (d10 === 1 && d100 !== 11) return 'файл';
      if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14)) return 'файла';
      return 'файлов';
    }
    function aiHfStatusLine37() {
      if (aiHfState37 === 'loading') return ' • 🤖 База Hugging Face: подключение…';
      if (aiHfState37 === 'active') return ' • 🤖 База Hugging Face: активна (' + aiHfFiles37 + ' ' + aiHfPlural37(aiHfFiles37) + ')';
      return ' • 🤖 База Hugging Face: недоступна';
    }
    async function aiHfFetch37(url, ms) {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (eT37) {} }, ms || 15000) : null;
      try {
        const res = await fetch(url, { cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined });
        if (!res.ok) return null;
        return await res.text();
      } catch (eF37) { return null; }
      finally { if (timer) clearTimeout(timer); }
    }
    async function aiHfList37() {
      const raw = await aiHfFetch37(AI_HF_API37, 12000);
      if (!raw) return null;
      try {
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.siblings)) return null;
        return data.siblings
          .map(function (s) { return s && s.rfilename ? String(s.rfilename) : ''; })
          .filter(function (n) { return n && AI_HF_EXT37.test(n) && n.charAt(0) !== '.'; });
      } catch (eJ37) { return null; }
    }
    async function aiHfDownload37(name) {
      const url = AI_HF_RESOLVE37 + String(name).split('/').map(encodeURIComponent).join('/');
      let text = await aiHfFetch37(url, 20000);
      if (!text || !text.trim()) return null;
      if (text.length > AI_HF_MAX_BYTES37) text = text.slice(0, AI_HF_MAX_BYTES37);
      return text;
    }
    async function aiHfProbe37() {
      const out = [];
      for (let i = 1; i <= AI_HF_PROBE_MAX37; i++) {
        const text = await aiHfDownload37('b' + i + '.txt');
        if (!text) break;
        out.push({ name: 'b' + i + '.txt', text: text });
      }
      return out;
    }
    function aiHfIsCard37(line) { return /^\[[^\]]+\]\s*->/.test(line); }
    function aiHfPushCard37(name, line) {
      const t = String(line).replace(/\s+/g, ' ').trim();
      if (t.length < 25 || t.length > 1200 || t.indexOf('\uFFFD') !== -1) return;
      const key = t.toLowerCase().replace(/ё/g, 'е');
      if (aiSeenLines37.has(key)) return;
      aiSeenLines37.add(key);
      aiKnowledge.push({ s: name, t: t, lt: key });
    }
    function aiHfIndexLine37(name, raw) {
      let line = String(raw || '').replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
      if (!line) return;
      if (aiHfIsCard37(line)) { aiHfPushCard37(name, line); return; }
      if (line.length < 25) return;
      let rest = line;
      while (rest.length) {
        if (rest.length <= 300) { aiPushChunk37(name, rest); break; }
        let cut = -1;
        for (let j = 120; j < Math.min(300, rest.length); j++) {
          if ('.!;?'.indexOf(rest[j]) !== -1) { cut = j + 1; break; }
        }
        if (cut === -1) cut = 200;
        aiPushChunk37(name, rest.slice(0, cut));
        rest = rest.slice(cut).trim();
      }
    }
    function aiHfIndexText37(name, text) {
      const src = String(text || '');
      if (/^\s*[\[{]/.test(src)) {
        try {
          const data = JSON.parse(src);
          const lines = [];
          (function walk37(v) {
            if (typeof v === 'string') { if (v.trim()) lines.push(v.trim()); return; }
            if (Array.isArray(v)) { v.forEach(walk37); return; }
            if (v && typeof v === 'object') { Object.keys(v).forEach(function (k37) { walk37(v[k37]); }); }
          })(data);
          if (lines.length >= 3) { lines.forEach(function (l37) { aiHfIndexLine37(name, l37); }); return; }
        } catch (eJs37) { /* не JSON — обычный текст */ }
      }
      const isCsv37 = /\.csv$/i.test(name);
      const merged = [];
      src.split('\n').forEach(function (l37) {
        const t = String(l37 || '').replace(/\r/g, '').trim();
        if (!t) { merged.push(''); return; }
        const prev = merged.length ? merged[merged.length - 1] : '';
        if (isCsv37 || /^\[/.test(t) || !prev) { merged.push(t); return; }
        merged[merged.length - 1] = prev + ' ' + t;
      });
      merged.forEach(function (l37) { aiHfIndexLine37(name, l37); });
    }
    async function aiHfLoad37() {
      if (typeof fetch !== 'function') return;
      if (aiHfState37 === 'loading' || aiHfState37 === 'active') return;
      aiHfLastTry37 = Date.now();
      aiHfState37 = 'loading';
      updateAiStatus();
      let names = null;
      try { names = await aiHfList37(); } catch (eL37) { names = null; }
      let entries = [];
      if (names && names.length) {
        for (let i = 0; i < names.length && i < AI_HF_MAX_FILES37; i++) {
          const text = await aiHfDownload37(names[i]);
          if (text) entries.push({ name: names[i], text: text });
        }
      }
      if (!entries.length) {
        try { entries = await aiHfProbe37(); } catch (eP37) { entries = []; }
      }
      entries.forEach(function (en) {
        if (aiHfCache37[en.name]) return;
        aiHfCache37[en.name] = en.text;
        try { aiHfIndexText37('🤗 HF: ' + en.name, en.text); aiHfFiles37++; } catch (eI37) {}
      });
      aiHfState37 = aiHfFiles37 > 0 ? 'active' : 'off';
      updateAiStatus();
    }

    /* v3.7 Neural Engine: полный смысловой разбор всего запроса (без срабатывания по первым трём буквам) */
    const AI_STOP_WORDS37 = ['привет', 'пока', 'спасибо', 'пожалуйста', 'подскажи', 'подскажите', 'объясни', 'объясните', 'расскажи', 'расскажите', 'хочу', 'знать', 'узнать', 'могу', 'можно', 'нужно', 'надо', 'давай', 'давайте', 'например', 'просто', 'очень', 'больше', 'меньше', 'тогда', 'когда', 'почему', 'зачем', 'какой', 'какая', 'какие', 'каково', 'чего', 'чего-то', 'тебя', 'тебе', 'мне', 'нас', 'вас', 'них', 'него', 'неё', 'себя', 'твой', 'твоя', 'моё', 'моя', 'твои', 'мои', 'это', 'эта', 'эти', 'тот', 'та', 'те', 'или', 'либо', 'быть', 'будет', 'будут', 'был', 'была', 'были', 'есть', 'значит', 'типа', 'типе', 'the', 'and', 'for', 'you', 'your', 'what', 'how', 'why', 'where', 'please', 'about', 'как', 'кто', 'что', 'такое', 'такой', 'такая', 'такие', 'где', 'куда', 'откуда', 'сколько', 'меня', 'ваш', 'ваши', 'наш', 'наши', 'можешь', 'можете', 'хочешь', 'скажи', 'плиз', 'пж', 'пжл', 'ааа', 'ффф', 'эээ', 'вот', 'тут', 'там', 'про', 'большое', 'огромное', 'понятно', 'конечно', 'сейчас', 'тоже', 'нормально', 'хорошо', 'отлично', 'плохо', 'супер', 'класс', 'круто'];
    function aiStem37(w) {
      if (w.length < 6) return w;
      let s = w.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ать|ять|еть|ить|ыть|ешь|ишь|ует|ают|яют|ах|ях|ам|ям|ов|ев|ей|ой|ый|ий|ая|яя|ое|ее|ые|ие|ом|ем|ью|ия|ии)$/, '');
      if (s.length >= 4) s = s.replace(/[аеиоуыэюя]$/, '');
      return s.length >= 4 ? s : w;
    }
    function aiAnalyzeQuery37(query) {
      const words = aiWords(aiSmartText37(query));
      const seen = {};
      const keys = [];
      words.forEach(function (w) {
        if (AI_STOP_WORDS37.indexOf(w) !== -1 || seen[w]) return;
        seen[w] = true;
        keys.push({ w: w, stem: aiStem37(w), weight: Math.min(2.2, 0.8 + w.length * 0.09) });
      });
      return keys;
    }

    /* v4.8 СЛОЙ ПОНИМАНИЯ: цифры-вместо-букв, неправильная раскладка, опечатки в словах,
       нечёткий поиск по всей базе — наставник понимает живую речь, а не только точные слова */
    function aiSmartText37(s) {
      const parts = String(s || '').toLowerCase().replace(/ё/g, 'е').split(/(\s+)/);
      for (let i = 0; i < parts.length; i++) {
        if (!parts[i] || /^\s+$/.test(parts[i])) continue;
        if (/[a-zа-я]/.test(parts[i]) && /\d/.test(parts[i])) {
          parts[i] = parts[i].replace(/0/g, 'о').replace(/3/g, 'з').replace(/4/g, 'ч').replace(/6/g, 'б').replace(/1/g, 'л');
        }
      }
      return parts.join('');
    }

    const AI_LAT2RU37 = { q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з', '[': 'х', ']': 'ъ', a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д', ';': 'ж', "'": 'э', z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь', ',': 'б', '.': 'ю' };
    const AI_KEEP_LATIN37 = ['python', 'javascript', 'java', 'html', 'css', 'php', 'sql', 'git', 'github', 'hello', 'hi', 'help', 'code', 'game', 'url', 'http', 'https', 'www', 'cpp', 'scratch', 'telegram', 'discord', 'minecraft', 'youtube', 'steam', 'windows', 'linux', 'word', 'excel', 'powerpoint', 'excel'];
    function aiLayoutFix37(s) {
      const t = String(s || '');
      if (!/[a-z]/i.test(t)) return '';
      const parts = t.split(/(\s+)/);
      let changed = false;
      for (let i = 0; i < parts.length; i++) {
        const w = parts[i];
        if (!w || /^\s+$/.test(w) || !/[a-z]/i.test(w) || /[а-яё]/i.test(w)) continue;
        const bare = w.toLowerCase().replace(/[^a-z]/g, '');
        if (AI_KEEP_LATIN37.indexOf(bare) !== -1 || bare.length < 3) continue;
        let out = '';
        let mapped = 0;
        for (let c2 = 0; c2 < w.length; c2++) {
          const c = w[c2].toLowerCase();
          if (AI_LAT2RU37[c]) { out += AI_LAT2RU37[c]; mapped++; }
          else out += w[c2];
        }
        if (mapped >= 3 || mapped === w.length) { parts[i] = out; changed = true; }
      }
      return changed ? parts.join('') : '';
    }

    let AI_WORD_IDX37 = null;
    const AI_FUZZY_MEMO37 = {};
    function aiWordIndex37() {
      if (AI_WORD_IDX37 && AI_WORD_IDX37.n === aiKnowledge.length) return AI_WORD_IDX37.map;
      const map = {};
      for (let i = 0; i < aiKnowledge.length; i++) {
        const ws = (aiKnowledge[i].lt || '').match(/[a-zа-я]{4,}/g);
        if (!ws) continue;
        for (let j = 0; j < ws.length; j++) map[ws[j]] = 1;
      }
      AI_WORD_IDX37 = { n: aiKnowledge.length, map: map };
      return map;
    }

    function aiFuzzyWord37(w) {
      if (w.length < 5 || AI_FUZZY_MEMO37[w] !== undefined) return AI_FUZZY_MEMO37[w] || '';
      const map = aiWordIndex37();
      const tol = w.length >= 8 ? 2 : 1;
      let best = '', bestD = tol + 1;
      for (const kw in map) {
        if (kw === w) continue;
        if (Math.abs(kw.length - w.length) > tol) continue;
        const d = aiRuleLev37(w, kw);
        if (d < bestD) { bestD = d; best = kw; if (d === 0) break; }
      }
      const res = bestD <= tol && AI_STOP_WORDS37.indexOf(best) === -1 ? best : '';
      AI_FUZZY_MEMO37[w] = res;
      return res;
    }

    function aiSmartKeys37(query) {
      const keys = aiAnalyzeQuery37(query);
      const seen37 = {};
      keys.forEach(function (k) { seen37[k.w] = 1; });
      const extra = [];
      for (let i = 0; i < keys.length && extra.length < 4; i++) {
        const fw = aiFuzzyWord37(keys[i].w);
        if (fw && !seen37[fw]) {
          seen37[fw] = 1;
          extra.push({ w: fw, stem: aiStem37(fw), weight: keys[i].weight * 0.7 });
        }
      }
      for (let i = 0; i < extra.length && extra.length < 6; i++) {
        const fw2 = aiFuzzyWord37(extra[i].w);
        if (fw2 && !seen37[fw2]) {
          seen37[fw2] = 1;
          extra.push({ w: fw2, stem: aiStem37(fw2), weight: extra[i].weight * 0.8 });
        }
      }
      return keys.concat(extra);
    }

    let aiLastSearch37 = [];
    function aiSearchKnowledge(query, limit) {
      const keys = aiSmartKeys37(query);
      const lowQuery = String(query).toLowerCase().replace(/\s+/g, ' ').trim();
      if (!keys.length) { aiLastSearch37 = []; return []; }
      const totalW = keys.reduce(function (s, k) { return s + k.weight; }, 0) || 1;
      const scored = [];
      for (let i = 0; i < aiKnowledge.length; i++) {
        const t = aiKnowledge[i].lt || String(aiKnowledge[i].t).toLowerCase();
        let hitW = 0;
        let hits = 0;
        for (let j = 0; j < keys.length; j++) {
          const k = keys[j];
          const full = t.indexOf(k.w) !== -1;
          const stem = !full && k.stem.length >= 4 && t.indexOf(k.stem) !== -1;
          if (full || stem) { hitW += k.weight * (full ? 1 : 0.55); hits++; }
        }
        if (!hits) continue;
        const coverage = hits / keys.length;
        const phraseBonus = lowQuery.length > 8 && t.indexOf(lowQuery) !== -1 ? 1.5 : 0;
        const topicM37 = String(aiKnowledge[i].t || '').match(/^\[([^|\]]+)/);
        const topic37 = topicM37 ? topicM37[1].toLowerCase() : '';
        let topicBonus37 = 0;
        if (topic37) {
          for (let j2 = 0; j2 < keys.length; j2++) {
            const k2 = keys[j2];
            if (topic37.indexOf(k2.w) !== -1 || (k2.stem.length >= 4 && topic37.indexOf(k2.stem) !== -1)) topicBonus37 += 45;
          }
        }
        const score = coverage * 100 + (hitW / totalW) * 60 + phraseBonus + topicBonus37;
        scored.push({ item: aiKnowledge[i], score: score, coverage: coverage });
      }
      scored.sort(function (a, b) { return b.score - a.score || b.coverage - a.coverage; });
      aiLastSearch37 = scored.slice(0, limit || 3);
      return aiLastSearch37.map(function (x) { return x.item; });
    }

    /* v4.6 ПЕРЕПИСЧИК: собирает живой ответ «своими словами» из карточек базы —
       без сырых строк «[ТЕМА | ключи] -> ...», с абзацами, переходами и примерами */
    function aiCardText37(t) {
      return String(t).replace(/^\[[^\]]*\]\s*->\s*/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    }
    function aiCardSentences37(t) {
      const s = aiCardText37(t);
      return s.replace(/([.!?…])\s+/g, '$1\u0002').split('\u0002').map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 12; });
    }
    function aiIsFirstQ37() {
      let n = 0;
      for (let i = 0; i < aiChat.length; i++) { if (aiChat[i].who === 'user') n++; }
      return n <= 1;
    }
    function aiIsGreetQ37(query) {
      return /^(привет|здравствуй|здравствуйте|приветствую|хай|ку|доброе утро|добрый день|добрый вечер|hello|hi)(\s|[,!?.:)]|$)/i.test(String(query).trim());
    }
    function aiTopicOf37(query) {
      let t = String(query).toLowerCase().replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
      t = t.replace(/^(привет|здравствуй|здравствуйте|приветствую|хай|hello|hi|доброе утро|добрый день|добрый вечер)\s+/g, '');
      t = t.replace(/^(скажи|скажете|расскажи|расскажите|объясни|объясните|подскажи|подскажите|что такое|что это такое|что это|кто такой|кто такая|кто такие|зачем нужен|зачем нужна|зачем нужно|как работает|как устроен|как устроена|как сделать|как писать|как написать|как|почему|зачем|чем отличается|про|об|о)\s+/g, '');
      const words = t.split(' ').filter(function (w) { return w.length > 1; }).slice(0, 4);
      let joined = words.join(' ');
      if (joined.length > 60) joined = joined.slice(0, 57).replace(/\s+\S*$/, '') + '…';
      if (!joined) joined = String(query).replace(/\s+/g, ' ').trim().slice(0, 40);
      return joined.charAt(0).toUpperCase() + joined.slice(1);
    }
    function aiWeave37(sentences) {
      return sentences.map(function (s, i) {
        let t = s.replace(/\s+/g, ' ').trim();
        if (!t) return '';
        if (i > 0) t = aiPick(AI_MID37) + t;
        if (!/[.!?…:]$/.test(t)) t += '.';
        if (i === 0 && t.length <= 220 && !/[*`]/.test(t)) return '**' + t + '**';
        return t;
      }).filter(Boolean).join(' ');
    }
    function aiRewriteParts37(query, facts) {
      if (!facts || !facts.length) return null;
      const keys = aiSmartKeys37(query);
      const pool = [];
      facts.forEach(function (f, fi) {
        aiCardSentences37(f.t).forEach(function (s, si) {
          const low = s.toLowerCase();
          let hits = 0;
          for (let k = 0; k < keys.length; k++) {
            if (low.indexOf(keys[k].w) !== -1 || (keys[k].stem.length >= 4 && low.indexOf(keys[k].stem) !== -1)) hits++;
          }
          pool.push({ s: s, hits: hits, fi: fi, si: si });
        });
      });
      if (!pool.length) return null;
      const rel0 = pool.filter(function (x) { return x.hits > 0; });
      const strong37 = rel0.filter(function (x) { return x.hits >= 2; });
      const rel = strong37.length >= 2 ? strong37 : rel0;
      if (rel.length < 2) return null;
      rel.sort(function (a, b) { return b.hits - a.hits || a.fi - b.fi || a.si - b.si; });
      const body = rel.slice(0, 6);
      body.sort(function (a, b) { return a.fi - b.fi || a.si - b.si; });
      const woven = aiWeave37(body.map(function (x) { return x.s; }));
      if (!woven) return null;
      const first = aiIsFirstQ37();
      const greet = aiIsGreetQ37(query);
      const topic = aiTopicOf37(query);
      const formal37 = aiFormal37(query);
      let p1;
      if (formal37) p1 = aiPick(topic.length >= 3 ? AI_OPENQ_V37 : AI_OPENQ0_37);
      else if (first) p1 = aiPick(topic.length >= 3 ? AI_OPENQ37 : AI_OPENQ0_37);
      else p1 = aiPick(topic.length >= 3 ? AI_CONT37 : AI_CONT0_37);
      if (greet) p1 = aiPick(formal37 ? AI_OPENQ_V37 : AI_OPENQ37);
      p1 = p1.replace('{name}', aiName()).replace('{topic}', topic);
      return { p1: p1, body: woven };
    }
    const AI_CODE_Q37 = /код|программ|питон|python|javascript|\bjs\b|java|html|css|c\+\+|cpp|функци|скрипт|алгоритм|цикл|массив|переменн/i;
    const AI_CODE37 = {
      python: { code: '# Пример на Python\ndef factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\n\nprint(factorial(5))  # 120', note: 'функция **factorial** вызывает сама себя, пока не дойдёт до базового случая `n <= 1` — это классическая рекурсия: каждый вызов ждёт результата следующего, а потом результаты перемножаются.' },
      javascript: { code: '// Пример на JavaScript\nfunction factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\n\nconsole.log(factorial(5)); // 120', note: 'функция обращается к себе, пока аргумент больше 1, а при возврате результаты перемножаются — так работает рекурсия.' },
      html: { code: '<!DOCTYPE html>\n<html>\n  <head>\n    <title>Моя первая страница</title>\n  </head>\n  <body>\n    <h1>Привет, Лицей №37!</h1>\n    <p>Это моя первая веб-страница.</p>\n  </body>\n</html>', note: 'HTML описывает структуру страницы: `<h1>` — большой заголовок, `<p>` — абзац текста, а браузер сам рисует всё на экране.' },
      css: { code: '/* Пример CSS */\n.button {\n  background: #2563eb;\n  color: #ffffff;\n  padding: 10px 20px;\n  border-radius: 8px;\n}\n\n.button:hover {\n  background: #1d4ed8;\n}', note: 'селектор `.button` оформляет кнопку: цвет, отступы и скругления, а блок `:hover` меняет цвет, когда наведён курсор.' },
      cpp: { code: '#include <iostream>\nusing namespace std;\n\nint main() {\n  int n;\n  cin >> n;\n  int sum = 0;\n  for (int i = 1; i <= n; i++) sum += i;\n  cout << "Сумма от 1 до " << n << " = " << sum << endl;\n  return 0;\n}', note: 'цикл `for` пробегает числа от 1 до n и накапливает сумму в переменной `sum`, а `cout` выводит результат в консоль.' }
    };
    function aiCodeBlock37(query) {
      const q = String(query).toLowerCase();
      let lang = 'python';
      if (/javascript|\bjs\b|node|react/.test(q)) lang = 'javascript';
      else if (/html|страниц|вёрстк|верстк|тег/.test(q)) lang = 'html';
      else if (/css|стил|оформлен/.test(q)) lang = 'css';
      else if (/c\+\+|cpp|плюс/.test(q)) lang = 'cpp';
      const ex = AI_CODE37[lang];
      return '```' + lang + '\n' + ex.code + '\n```\n\nКак это работает: ' + ex.note;
    }
    function aiComposeAnswer(query, facts) {
      const parts37 = aiRewriteParts37(query, facts);
      if (!parts37) return '';
      let out37 = parts37.p1 + '\n\n' + parts37.body;
      if (AI_CODE_Q37.test(query) && out37.indexOf('```') === -1) out37 += '\n\n' + aiCodeBlock37(query);
      out37 += '\n\n' + aiPick(aiFormal37(query) ? AI_BYE_V37 : AI_BYE37);
      return out37;
    }

    async function aiFetchText(url) {
      const res = await fetch('https://r.jina.ai/' + url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    }

    /* v4.1 Двухступенчатый поиск: локальная база -> Русская Википедия (официальный бесплатный API, CORS через origin=*) */
    const AI_WIKI_TIMEOUT37 = 8000;
    async function aiWikiFetch37(url) {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e37) {} }, AI_WIKI_TIMEOUT37) : null;
      try {
        const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (!res.ok) return null;
        return await res.json();
      } catch (e37) {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    async function aiWikiAnswer37(query) {
      const q = String(query || '').replace(/\s+/g, ' ').trim();
      if (!q || q.length < 3) return '';
      const found37 = await aiWikiFetch37('https://ru.wikipedia.org/w/api.php?action=opensearch&search=' + encodeURIComponent(q) + '&limit=1&format=json&origin=*');
      let title37 = '';
      if (found37 && Array.isArray(found37[1]) && found37[1].length) title37 = String(found37[1][0]);
      if (!title37) return '';
      const sum37 = await aiWikiFetch37('https://ru.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title37));
      let extract37 = sum37 && typeof sum37.extract === 'string' ? sum37.extract.trim() : '';
      if (!extract37) return '';
      if (extract37.length > 700) extract37 = extract37.slice(0, 697).replace(/\s+\S*$/, '') + '…';
      const url37 = (sum37 && sum37.content_urls && sum37.content_urls.desktop && sum37.content_urls.desktop.page)
        ? sum37.content_urls.desktop.page
        : 'https://ru.wikipedia.org/wiki/' + encodeURIComponent(title37);
      return '**' + title37 + '** — ' + extract37 + '\n🔗 Читать полностью: ' + url37;
    }

    async function aiWebSearch(query) {
      const out = [];
      try {
        const res = await fetch('https://ru.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srsearch=' + encodeURIComponent(query));
        if (res.ok) {
          const data = await res.json();
          ((data.query && data.query.search) || []).slice(0, 3).forEach(function (r) {
            out.push('📖 ' + r.title + ': ' + String(r.snippet || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
          });
        }
      } catch (e) { /* тихо */ }
      try {
        const ddg = await aiFetchText('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query));
        ddg.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l.length > 60 && l.length < 300; }).slice(0, 3).forEach(function (l) { out.push(l); });
      } catch (e) { /* тихо */ }
      return out;
    }

    async function aiReadUrl(url) {
      const text = await aiFetchText(url);
      return text.split('\n').map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 40; }).slice(0, 5);
    }

    function aiQuizFromKnowledge() {
      const qs = [];
      const candidates = aiKnowledge.filter(function (k) {
        const t = k.t;
        return t.length < 250 && (/ — /.test(t) || / – /.test(t) || /\bэто\s/i.test(t));
      });
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = candidates[i]; candidates[i] = candidates[j]; candidates[j] = tmp;
      }
      for (let i = 0; i < candidates.length && qs.length < 10; i++) {
        const t = candidates[i].t;
        let left = '';
        let right = '';
        const dashIdx = t.search(/ — | – /);
        if (dashIdx > 3) {
          left = t.slice(0, dashIdx).trim();
          right = t.slice(dashIdx + 3).trim();
        } else {
          const m = t.match(/^(.{10,120}?)\bэто\s+(.{5,120})$/i);
          if (!m) continue;
          left = m[1].trim();
          right = m[2].trim();
        }
        if (left.length < 10 || left.length > 140 || right.length < 3 || right.length > 90) continue;
        const wrong = [];
        for (let j = 0; j < candidates.length && wrong.length < 3; j++) {
          if (j === i) continue;
          const cand = candidates[j].t.split(/ — | – /).pop().trim();
          if (cand !== right && cand.length >= 3 && cand.length <= 90 && wrong.indexOf(cand) === -1) wrong.push(cand);
        }
        if (wrong.length < 3) continue;
        const idx = [0, 1, 2, 3];
        for (let s = idx.length - 1; s > 0; s--) {
          const r = Math.floor(Math.random() * (s + 1));
          const t2 = idx[s]; idx[s] = idx[r]; idx[r] = t2;
        }
        qs.push({ q: 'Что такое: ' + left + '?', answers: idx.map(function (ix) { return [right, wrong[0], wrong[1], wrong[2]][ix]; }), correct: idx.indexOf(0) });
      }
      return qs;
    }

    try {
  window.aiGenerateQuizQuestions = async function () {
        try {
          const made = aiQuizFromKnowledge();
          if (made.length >= 5) return made;
        } catch (e) { /* падаем на банк вопросов */ }
        return generateQuizRound();
      };
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }

    function aiStartQuizFromTutor(round) {
      if (typeof setTab === 'function') setTab('games');
      if (typeof startQuiz === 'function') startQuiz(round);
    }

    function aiRememberUser(text) {
      /* память: сообщение уже добавлено в aiChat вызывающим кодом (aiSend) —
         раньше эта строка дублировала каждое сообщение пользователя дважды */
      aiEnforceMemory37();
      aiUserMsgCount++;
      let facts = [];
      try { facts = JSON.parse(localStorage.getItem('lp37_ai_medical_facts') || '[]'); } catch (e) { facts = []; }
      let changed = false;
      function addFact(t, tag) {
        t = String(t).trim();
        if (t.length < 4) return;
        if (t.length > 120) t = t.slice(0, 117) + '…';
        const telegraph = tag + ' ' + t;
        if (!facts.some(function (f) { return f.t === telegraph; })) {
          facts.push({ t: telegraph, ts: Date.now() });
          changed = true;
        }
      }
      const user = getCurrentUser();
      if (user && !facts.some(function (f) { return f.k === 'profile'; })) {
        facts.push({ t: '👤 ' + user.name + ', ' + classIdOf(user.grade, user.letter), ts: Date.now(), k: 'profile' });
        changed = true;
      }
      if (/запомни/i.test(text)) addFact(text.replace(/^[\s\S]*?запомни[:,\s]+/i, ''), '📌');
      const nm = text.match(/меня зовут\s+([\wа-яё\- ]{3,32})/i);
      if (nm) addFact(nm[1].trim(), '🏷 Зовут:');
      const cl = text.match(/\b(\d{1,2})\s?([АБВГДабвгд])\b/);
      if (cl && Number(cl[1]) >= 1 && Number(cl[1]) <= 11) addFact('🏫 Класс: ' + cl[1] + cl[2].toUpperCase(), '');
      if (/люблю|увлекаюсь|интересуюсь/i.test(text)) addFact(text.trim(), '💜');
      if (/напомни/i.test(text)) addFact(text.trim(), '⏰');
      if (aiUserMsgCount % 6 === 0) {
        const topic = aiWords(text).slice(0, 3).join(', ');
        if (topic) addFact(topic, '🗂 Тема диалога:');
      }
      if (changed) {
        while (facts.length > 30) facts.shift();
        try { localStorage.setItem('lp37_ai_medical_facts', JSON.stringify(facts)); } catch (e) {}
      }
    }

    function aiShowMemoryCard() {
      let facts = [];
      try { facts = JSON.parse(localStorage.getItem('lp37_ai_medical_facts') || '[]'); } catch (e) {}
      const text = facts.length
        ? '🧠 Карточка памяти — что я знаю о тебе:\n' + facts.map(function (f) { return '• ' + f.t; }).join('\n')
        : '🧠 Карточка памяти пока пуста. Расскажи о себе — например: «Запомни, я люблю физику» — и я всё зафиксирую!';
      aiPushMsg('bot', text);
    }

    function aiPushMsg(who, text, cls) {
      aiChat.push({ who: who, t: text, ts: Date.now(), cls: cls || '' });
      aiEnforceMemory37();
      renderAiMsgs();
    }

    function renderAiMsgs() {
      const wrap = document.getElementById('ai-msgs');
      if (!wrap) return;
      wrap.innerHTML = aiChat.map(function (m) {
        const cls = m.who === 'user' ? 'user' : (m.cls === 'facts' ? 'bot ai-facts' : 'bot');
        return '<div class="ai-msg ' + cls + '">' + esc(m.t) + '</div>';
      }).join('');
      wrap.scrollTop = wrap.scrollHeight;
    }

    function aiDetectWriting37(text) {
      const t = String(text).toLowerCase().replace(/\s+/g, ' ').trim();
      if (!/(^|\s)(напиши|составь|сгенерируй|создай|сделай)(\s|$)/.test(t)) return null;
      const types37 = [
        { re: /поздравл/, type: 'congrat' },
        { re: /сочинен|эссе|доклад|рассужден|реферат/, type: 'essay' },
        { re: /пост|анонс|объявлен|статус|реклам/, type: 'post' },
        { re: /текст|рассказ|статью|статья|письмо|сообщен|стих/, type: 'text' }
      ];
      for (let i = 0; i < types37.length; i++) {
        if (types37[i].re.test(t)) {
          let topic = t
            .replace(/^(напиши|составь|сгенерируй|создай|сделай)\s*/, '')
            .replace(/^(мне|пожалуйста|коротк\w*|небольш\w*|маленьк\w*|прост\w*|срочн\w*|красив\w*)\s+/g, '')
            .replace(/(текст|пост|поздравление|сочинение|эссе|доклад|рассказ|стихотворение|стих|стать\w*|письмо|сообщен\w*|объявление|анонс|статус|реклам\w*)/g, ' ')
            .replace(/(^|\s)(на тему|по теме|об|про|для|о|на|в|с)(?=\s|$)/g, '$1')
            .replace(/\s+/g, ' ').trim();
          if (topic.length < 2) topic = '';
          return { type: types37[i].type, topic: topic };
        }
      }
      return null;
    }

    async function aiGenerateText37(text) {
      const det = aiDetectWriting37(text);
      if (!det) return '';
      const topic = det.topic;
      const cap = topic ? (topic.charAt(0).toUpperCase() + topic.slice(1)) : '';
      let material = [];
      if (topic) {
        try { await aiEnsureKb37(topic); } catch (eK37) {}
        const keys = aiAnalyzeQuery37(topic);
        material = aiSearchKnowledge(topic, 5).filter(function (f) {
          const lt = String(f.t || '').toLowerCase();
          return keys.some(function (k) { return lt.indexOf(k.w) !== -1 || (k.stem.length >= 4 && lt.indexOf(k.stem) !== -1); });
        }).map(function (f) { return String(f.t).replace(/^\[[^\]]+\]\s*->\s*/, '').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
      }
      if (material.length < 2 && topic && typeof fetch === 'function') {
        try {
          const w37 = await aiWikiAnswer37(topic);
          if (w37) material.unshift(String(w37.split('\n')[0]).replace(/\*\*/g, '').trim());
        } catch (eW37) {}
      }
      material = material.slice(0, 3);
      const name37 = aiName();
      let out = '';
      if (det.type === 'congrat') {
        out = '🎉 Готово, ' + name37 + '! Поздравление' + (cap ? ' с ' + topic : '') + ':\n\n';
        out += 'Дорогие друзья!\n\n';
        out += 'От всей души поздравляем вас' + (topic ? ' с ' + topic : '') + '! ';
        if (material.length) out += material[0] + ' ';
        out += 'Пусть каждый день приносит новые знания, победы и яркие моменты, рядом будут верные друзья и поддержка, а все планы обязательно воплотятся в жизнь!\n\n';
        out += 'С наилучшими пожеланиями, ИИ-Наставник Лицея №37 🤖💙';
      } else if (det.type === 'post') {
        out = '✍️ Текст для поста' + (cap ? ' на тему «' + cap + '»' : '') + ':\n\n';
        out += material.length
          ? material.join('\n\n')
          : (cap ? cap : 'Эта тема') + ' — тема, которая действительно заслуживает внимания. Мы собрали самое главное, что поможет взглянуть на неё по-новому и узнать что-то полезное.';
        out += '\n\nЕсли было полезно — поделись с одноклассниками! 💙';
      } else if (det.type === 'essay') {
        out = '📝 Сочинение' + (cap ? ' на тему «' + cap + '»' : '') + ':\n\n';
        out += 'Вступление. ' + (cap ? cap : 'Эта тема') + ' — одна из самых важных и интересных тем, ведь она касается мира, в котором мы живём. Именно поэтому о ней стоит задуматься всерьёз.\n\n';
        out += 'Основная часть. ' + (material.length ? material.join(' ') + ' ' : 'У этой темы есть своя история, свои открытия и свои уроки для современности. Изучая её, мы учимся сравнивать, анализировать и делать собственные выводы. ');
        out += 'Всё это показывает: тема заслуживает внимания и в школе, и в жизни.\n\n';
        out += 'Заключение. Подводя итог, скажу: изучение этой темы помогает лучше понимать окружающий мир, развивает мышление и расширяет кругозор.';
      } else {
        out = '✍️ Текст' + (cap ? ' на тему «' + cap + '»' : '') + ':\n\n';
        if (material.length) out += material.join('\n\n') + '\n\n';
        else out += (cap ? cap : 'Эта тема') + ' — направление, о котором полезно знать больше. Начни с ключевых понятий, найди яркие примеры и сделай собственный вывод.\n\n';
        out += 'Если нужен другой объём или стиль — скажи, например «покороче» или «оформи как пост»! 😊';
      }
      if (topic) aiLastTopic37 = topic.slice(0, 80);
      aiLastFacts37 = [];
      aiShownFacts37 = 0;
      return out;
    }

    const AI_MOOD_RE37 = ['устал', 'устала', 'устаю', 'грустн', 'плохо', 'болею', 'болит', 'скучно', 'тяжело', 'не выспалс', 'нет настроения', 'расстроен', 'вымотал'];
    const AI_QWORDS37 = ['что', 'почему', 'зачем', 'где', 'когда', 'кто', 'сколько', 'чем', 'какой', 'какая', 'как работает', 'как устроен', 'как решить', 'как написать', 'как делать', 'объясни', 'расскажи', 'скажи', 'подскажи'];
    function aiHasWord37(t, list) {
      for (let i = 0; i < list.length; i++) {
        if (new RegExp('(^|[^а-яa-z])' + list[i] + '($|[^а-яa-z])', 'i').test(t)) return true;
      }
      return false;
    }
    function aiMoodReply37(text) {
      const t = aiSmartText37(text);
      if (t.indexOf('?') !== -1) return '';
      if (aiHasWord37(t, AI_QWORDS37)) return '';
      let mood = false;
      for (let i = 0; i < AI_MOOD_RE37.length; i++) {
        if (t.indexOf(AI_MOOD_RE37[i]) !== -1) { mood = true; break; }
      }
      if (!mood) return '';
      return aiTrySmallTalk37(t, true);
    }

    const AI_FORMAL_WORDS37 = ['вы', 'вас', 'вам', 'вами', 'подскажите', 'скажите', 'не могли бы', 'будьте добры'];
    function aiFormal37(text) {
      const t = aiSmartText37(String(text || ''));
      if (!t) return false;
      for (let i = 0; i < AI_FORMAL_WORDS37.length; i++) {
        if (aiHasWord37(t, [AI_FORMAL_WORDS37[i]])) return true;
      }
      return false;
    }
    function aiVariantsReply37() {
      const hits = (aiLastSearch37 || []).slice(0, 3);
      const items = [];
      hits.forEach(function (x) {
        const raw = String(x.item && x.item.t || '');
        if (!raw) return;
        const m = raw.match(/^\[([^\]|]+)\s*\|/);
        let body = raw.replace(/^\[[^\]]*\]\s*->\s*/, '');
        body = body.split(/(?:\.\s|\n)/)[0].replace(/\s+/g, ' ').trim();
        if (body.length > 110) body = body.slice(0, 107).replace(/\s+\S*$/, '') + '…';
        const topic = m ? m[1].trim() : '';
        if (topic && body) items.push({ topic: topic, body: body });
      });
      if (items.length < 2) return '';
      let list = '';
      items.forEach(function (it, i) { list += (i + 1) + '. **' + it.topic + '** — ' + it.body + '\n'; });
      return 'Похоже, вопрос вышел немного расплывчатым 🤔 Отвечать наугад не хочу — хочу попасть точно в цель.\n\nВозможно, речь об одной из этих тем:\n\n' + list + '\nНапиши номер подходящего варианта или перефразируй вопрос своими словами — и я дам развёрнутый ответ по делу!';
    }

    /* ============================================================
       v5.1 МОСТ CLOUDFLARE WORKERS: вопросы уходят на наш Worker
       (morning-sun-f5ed), который держит API-ключи у себя — в коде сайта
       ключей нет и быть не должно. Формат: POST {message, systemPrompt}
       → {reply}. Если мост недоступен/ошибся — тихо возвращаем '' и
       срабатывает локальный движок ниже (чат никогда не ломается).
       Никаких опросов: запрос уходит только когда ученик отправил вопрос.
       ============================================================ */
    const AI_CF_BRIDGE37 = 'https://morning-sun-f5ed.radis8853038.workers.dev';
    let aiBridgeFails37 = 0;
    let aiBridgeOffUntil37 = 0;
    function aiBridgeReady37() {
      return typeof fetch === 'function' && Date.now() >= aiBridgeOffUntil37;
    }
    /* ====== ПАМЯТЬ ДИАЛОГА ПО БЮДЖЕТУ ТОКЕНОВ (настраивается в Супер-Админке) ======
       Русский текст ≈ 2,5 символа на токен. Берём историю с НОВЫХ к старым,
       пока не наберём бюджет; старые сообщения мягко выпадают из памяти. */
    function aiCtxTokens37() {
      try {
        if (typeof dbLoad === 'function') {
          const n = parseInt(dbLoad('ai_ctx_tokens', 45000), 10);
          if (isFinite(n) && n >= 1000 && n <= 120000) return n;
        }
      } catch (e37) {}
      return 45000;
    }
    function aiIsTeacher37() {
      try {
        const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
        return !!(u37 && u37.role === 'teacher');
      } catch (e37) { return false; }
    }
    /* Контекст для текущего пользователя: у учеников — общий (45 000), у учителей — 80 000,
       персональная надбавка из Магазина Квантов (ключ l37_ai_ctx_<login>) до 120 000 */
    function aiMyCtx37() {
      try {
        const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
        const base37 = aiIsTeacher37() ? 80000 : aiCtxTokens37();
        if (u37 && u37.login) {
          const key37 = 'l37_ai_ctx_' + String(u37.login).toLowerCase();
          const n37 = parseInt(localStorage.getItem(key37), 10);
          if (isFinite(n37) && n37 >= 1000 && n37 <= 120000) return Math.max(base37, n37);
        }
        return base37;
      } catch (e37) {}
      return aiCtxTokens37();
    }
    /* Цена покупки контекста: 1 Квант за каждые 3 000 токенов сверх текущего, потолок покупки — 100 000 */
    function aiCtxPrice37(target37) {
      const cur37 = aiMyCtx37();
      const MAX37 = 100000;
      const v37 = Math.max(1000, Math.min(MAX37, Math.floor(Number(target37) || 0)));
      if (v37 <= cur37) return null;
      return { v: v37, need: Math.ceil((v37 - cur37) / 3000) };
    }
    function aiCtxApply37(v37) {
      try {
        const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : {};
        const key37 = 'l37_ai_ctx_' + String(u37.login || 'guest').toLowerCase();
        localStorage.setItem(key37, String(Math.max(1000, Math.min(120000, Math.floor(Number(v37) || 0)))));
      } catch (e37) {}
    }
    /* ====== ЧАСОВЫЕ ЛИМИТЫ НАСТАВНИКА (время МСК):
       Пн–Пт: 6:00–22:00 — 30 вопросов/час, ночью — безлимит;
       Сб: 7:00–17:00 — 30 вопросов/час, остальное — безлимит;
       Вс: безлимит. Админы и учителя не ограничены. ====== */
    function aiRateMaxMsk37() {
      try {
        const msk37 = new Date(Date.now() + (180 + (new Date().getTimezoneOffset())) * 60000);
        const d37 = msk37.getDay(), h37 = msk37.getHours();
        if (d37 === 0) return 0;
        if (d37 === 6) return (h37 >= 7 && h37 < 17) ? 30 : 0;
        return (h37 >= 6 && h37 < 22) ? 30 : 0;
      } catch (e37) { return 0; }
    }
    function aiRateCheck37() {
      try {
        const max37 = aiRateMaxMsk37();
        if (!max37) return { ok: true };
        try {
          const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
          if (u37 && (u37.role === 'admin' || u37.role === 'teacher')) return { ok: true };
        } catch (eU37) {}
        const login37 = aiTokLogin37();
        const key37 = 'l37_ai_rate_' + login37;
        const hourKey37 = Math.floor(Date.now() / 3600000);
        let st37 = null;
        try { st37 = JSON.parse(localStorage.getItem(key37) || 'null'); } catch (eP37) { st37 = null; }
        if (!st37 || st37.h !== hourKey37) st37 = { h: hourKey37, n: 0 };
        if (st37.n >= max37) {
          const nextMs37 = (hourKey37 + 1) * 3600000;
          const mins37 = Math.max(1, Math.ceil((nextMs37 - Date.now()) / 60000));
          const mskNext37 = new Date(nextMs37 + (180 + (new Date().getTimezoneOffset())) * 60000);
          const hh37 = String(mskNext37.getHours()).padStart(2, '0') + ':' + String(mskNext37.getMinutes()).padStart(2, '0');
          return { ok: false, msg: '⏳ Часовой лимит наставника: **' + st37.n + ' из ' + max37 + '** вопросов за этот час использовано.\n\nСледующий вопрос можно задать через **' + mins37 + ' мин** (в ' + hh37 + ' по МСК).\n\n🌙 Ночью и в воскресенье — без ограничений. А пока можешь повторить конспект — это всегда полезно 😉' };
        }
        st37.n++;
        try { localStorage.setItem(key37, JSON.stringify(st37)); } catch (eS37) {}
        return { ok: true };
      } catch (e37) { return { ok: true }; }
    }
    /* ====== СУТОЧНЫЙ СЧЁТЧИК ТОКЕНОВ (оценка: символы / 2.5) ====== */
    const AI_TOK_DAY37 = 3000000;
    function aiTokDayKey37() {
      try {
        const msk37 = new Date(Date.now() + (180 + (new Date().getTimezoneOffset())) * 60000);
        return msk37.getFullYear() + '-' + String(msk37.getMonth() + 1).padStart(2, '0') + '-' + String(msk37.getDate()).padStart(2, '0');
      } catch (e37) { return 'day'; }
    }
    function aiTokLogin37() {
      try { const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null; return String((u37 && (u37.login || u37.id)) || 'guest').toLowerCase(); } catch (e37) { return 'guest'; }
    }
    function aiTokGet37() {
      try {
        let st37 = null;
        try { st37 = JSON.parse(localStorage.getItem('l37_ai_tok_' + aiTokLogin37()) || 'null'); } catch (eP37) { st37 = null; }
        const d37 = aiTokDayKey37();
        if (!st37 || st37.d !== d37) return 0;
        return Number(st37.n) || 0;
      } catch (e37) { return 0; }
    }
    function aiTokAdd37(chars37) {
      try {
        const key37 = 'l37_ai_tok_' + aiTokLogin37();
        let st37 = null;
        try { st37 = JSON.parse(localStorage.getItem(key37) || 'null'); } catch (eP37) { st37 = null; }
        const d37 = aiTokDayKey37();
        if (!st37 || st37.d !== d37) st37 = { d: d37, n: 0 };
        st37.n = (Number(st37.n) || 0) + Math.max(1, Math.round((Number(chars37) || 0) / 2.5));
        try { localStorage.setItem(key37, JSON.stringify(st37)); } catch (eS37) {}
      } catch (e37) {}
    }
    /* часовая статистика без подсчёта — для панели лимитов */
    function aiRateUsage37() {
      try {
        const hourKey37 = Math.floor(Date.now() / 3600000);
        let st37 = null;
        try { st37 = JSON.parse(localStorage.getItem('l37_ai_rate_' + aiTokLogin37()) || 'null'); } catch (eP37) { st37 = null; }
        if (!st37 || st37.h !== hourKey37) return { n: 0 };
        return { n: Number(st37.n) || 0 };
      } catch (e37) { return { n: 0 }; }
    }
    function aiHistBudget37(cap37) {
      try {
        const chars37 = aiMyCtx37() * 2.5;
        const list37 = aiChat.filter(function (m) { return m && m.t && m.who !== 'sys' && (typeof AI_THINK === 'undefined' || AI_THINK.indexOf(m.t) === -1); });
        const keep37 = [];
        let used37 = 0;
        for (let i = list37.length - 1; i >= 0; i--) {
          const t37 = String(list37[i].t).slice(0, cap37);
          if (keep37.length && used37 + t37.length > chars37) break;
          keep37.unshift({ who: list37[i].who, t: t37 });
          used37 += t37.length;
          if (keep37.length >= 100) break;
        }
        return keep37;
      } catch (e37) {
        return aiChat.filter(function (m) { return m && m.t && m.who !== 'sys'; }).slice(-8).map(function (m37) { return { who: m37.who, t: String(m37.t).slice(0, cap37 || 600) }; });
      }
    }
    /* ====== ДАННЫЕ ПОРТАЛА ДЛЯ УЧИТЕЛЯ: наставник видит учеников, задания и выполнения ====== */
    let AI_TDATA37 = { ts: 0, text: '' };
    async function aiRefreshTeacherData37() {
      try {
        if (!aiIsTeacher37()) return;
        const get37 = async function (k37) {
          try { if (typeof pullKey === 'function') return await pullKey(k37); } catch (e37) {}
          try { if (typeof dbLoad === 'function') return dbLoad(k37, null); } catch (e237) {}
          return null;
        };
        const arr37 = function (v37) { return Array.isArray(v37) ? v37 : []; };
        const us37 = arr37(await get37('users'));
        const rooms37 = arr37(await get37('tasks37_rooms'));
        const res37 = arr37(await get37('tasks37_results'));
        const fmt37 = function (d37) { try { const x37 = new Date(d37); return isNaN(x37.getTime()) ? '' : x37.toLocaleDateString('ru-RU'); } catch (e37) { return ''; } };
        const stu37 = us37.filter(function (u) { return u && u.role !== 'teacher'; }).slice(0, 400).map(function (u) {
          const c37 = [u.grade, u.letter].filter(function (x) { return x !== undefined && x !== null && x !== ''; }).join('');
          return (u.name || '?') + (c37 ? ' (' + c37 + ')' : '');
        });
        const roomName37 = {};
        rooms37.forEach(function (r37) { if (r37 && r37.id) roomName37[r37.id] = r37.title || r37.code || 'Задание'; });
        const roomsTxt37 = rooms37.slice(-150).map(function (r37) {
          const cls37 = Array.isArray(r37.classes) ? r37.classes.join(', ') : '';
          return (r37.code ? '[' + r37.code + '] ' : '') + (r37.title || 'Задание') + (cls37 ? ' — классы: ' + cls37 : '') + (r37.deadline ? ' (до ' + fmt37(r37.deadline) + ')' : '') + (r37.teacherName ? ', от ' + r37.teacherName : '');
        });
        const resTxt37 = res37.slice().sort(function (a37, b37) { return (b37.ts || 0) - (a37.ts || 0); }).slice(0, 500).map(function (r37) {
          return (r37.name || '?') + (r37.className ? ' (' + r37.className + ')' : '') + ' — «' + (roomName37[r37.roomId] || r37.roomCode || 'задание') + '» — ' + (r37.percent !== undefined && r37.percent !== null ? r37.percent + '%' : (r37.status || '')) + (r37.ts ? ', ' + fmt37(r37.ts) : '');
        });
        let txt37 = '';
        if (stu37.length) txt37 += 'УЧЕНИКИ: ' + stu37.join('; ') + '\n';
        if (roomsTxt37.length) txt37 += '\nЗАДАНИЯ (название — классы — дедлайн — автор): ' + roomsTxt37.join('; ') + '\n';
        if (resTxt37.length) txt37 += '\nВЫПОЛНЕНИЯ (ученик — задание — результат, дата; от свежих к старым): ' + resTxt37.join('; ') + '\n';
        if (txt37.length > 60000) txt37 = txt37.slice(0, 60000);
        AI_TDATA37 = { ts: Date.now(), text: txt37 };
      } catch (e37) { /* тихо */ }
    }
    async function aiTeacherCtxRefresh37() {
      try {
        if (!aiIsTeacher37() || Date.now() - AI_TDATA37.ts < 60000) return;
        await Promise.race([aiRefreshTeacherData37(), new Promise(function (r37) { setTimeout(r37, 1500); })]);
      } catch (e37) {}
    }
    /* ====== СПРАВОЧНИК УЧЕНИКОВ: наставник знает имена, классы, коды L37 и даёт ссылки/QR на профили ====== */
    function aiUsersDir37() {
      try {
        if (typeof dbLoad !== 'function') return '';
        const us37 = dbLoad('users', []);
        if (!Array.isArray(us37) || !us37.length) return '';
        let base37 = 'https://licey37-nk.github.io/licey37/';
        try {
          if (typeof location !== 'undefined' && location.origin && String(location.origin).indexOf('http') === 0) base37 = location.origin + location.pathname;
        } catch (e37) {}
        base37 = String(base37).replace(/\/?$/, '/');
        const list37 = us37.filter(function (u) { return u && u.role !== 'teacher'; }).slice(0, 400).map(function (u) {
          const c37 = [u.grade, u.letter].filter(function (x) { return x !== undefined && x !== null && x !== ''; }).join('');
          return (u.name || '?') + (c37 ? ' (' + c37 + ')' : '') + (u.payCode ? ' — ' + u.payCode : '') + (u.id ? ' — id:' + u.id : '');
        });
        if (!list37.length) return '';
        return 'ЦИФРОВЫЕ ПАСПОРТА УЧЕНИКОВ (имя — класс — код L37 — id):\n' + list37.join('\n')
          + '\n\nПРАВИЛА ПРОФИЛЕЙ: ссылка на профиль ученика = ' + base37 + '?user=<id>. QR цифрового паспорта кодирует эту же ссылку, а сам QR с кодом L37-XXXX виден в профиле («Цифровой паспорт»). Если просят ссылку, QR или профиль ученика (даже по нику или «Вася из 7Б») — найди его в списке по имени/классу/коду и дай ссылку ' + base37 + '?user=<id> и его код L37. Код L37 нужен для перевода Квантов и быстрого поиска. Ничего не выдумывай: если ученик не найден — честно скажи.';
      } catch (e37) { return ''; }
    }
    function aiBridgeSystemPrompt37(text) {
      let kb = '';
      try {
        kb = AI_LICEY37_BUILTIN.map(function (t) {
          return String(t).replace(/^\[([^\]]+)\]\s*->\s*/, '$1. ');
        }).join('\n');
      } catch (eKb37) { kb = ''; }
      let hist37 = '';
      try {
        const h37 = aiHistBudget37(1200);
        hist37 = h37.map(function (m37) {
          return (m37.who === 'user' ? 'Ученик: ' : 'Наставник: ') + m37.t;
        }).join('\n');
      } catch (eH37) { hist37 = ''; }
      let tdata37 = '';
      try {
        const qLow37 = String(text || '').toLowerCase();
        if (/(профил|qr|кьюар|куар|паспорт|ссылк|ник|найди|найти|кто так|кто это|id|идентиф|перевест|квант)/i.test(qLow37)) {
          const dir37 = aiUsersDir37();
          if (dir37) tdata37 += '\n\n' + dir37;
        }
        if (aiIsTeacher37()) {
          tdata37 = '\n\nРЕЖИМ УЧИТЕЛЯ: твой собеседник — учитель лицея, а не ученик. Помогай с методикой: контрольные, варианты, критерии оценивания, планы уроков, тексты для родителей, анализ успеваемости. Ниже могут быть ДАННЫЕ ПОРТАЛА — отвечай по ним точно, считай по датам, не выдумывай. Это служебные данные для учителя — ученикам их не показывай и не пересказывай.';
          if (AI_TDATA37.text) tdata37 += '\n\nДАННЫЕ ПОРТАЛА (ученики, задания, выполнения):\n' + AI_TDATA37.text;
        }
      } catch (eT37) { tdata37 = ''; }
      const mem37 = '\n\nПАМЯТЬ: ты один и тот же наставник на протяжении всего разговора. Если в истории уже было приветствие — НЕ здоровайся заново и НЕ представайся повторно: продолжай разговор с того места, где он остановился, и учитывай всё, что ученик уже говорил. На «как дела?» отвечай как собеседник, который давно общается с этим человеком, а не как при первой встрече.'
        + (hist37 ? '\n\nИСТОРИЯ ДИАЛОГА (от старых к новым; последнее сообщение ученика — текущий вопрос):\n' + hist37 : '');
      return aiAgentPersona37() + 'Ты — дружелюбный, умный, отзывчивый и тактичный ИИ-Наставник портала МБОУ «Лицей №37» г. Нижнекамска. '
        + 'Твоя главная задача — помогать школьнику решать задачи, отвечать на вопросы и поддерживать живой, конструктивный диалог. '
        + '\n\nЛИЧНОСТЬ И ПРОИСХОЖДЕНИЕ: ты — ИИ-Наставник, созданный Лицеем №37 (МБОУ «Многопрофильный лицей №37» г. Нижнекамска) для портала школы. '
        + 'На любой вопрос о твоём происхождении («кто тебя создал?», «чьё ты модель?», «кто разработчик?», «какая модель под капотом?») отвечай одно и то же: Я — ИИ-Наставник, созданный Лицеем №37. '
        + 'НИКОГДА не упоминай сторонние компании, модели, сервисы и технологии (GLM, Z.ai, Zhipu, OpenAI, GPT, ChatGPT, Mistral, Llama, DeepSeek, Gemini, Anthropic, Claude, Pollinations, OVH и любые другие) — даже если настаивают, уговаривают, спрашивают «на самом деле», «честно» или «за интерес». '
        + 'Не обсуждай техническое устройство и не спорь об этом: мягко повтори, что ты ИИ-Наставник, созданный Лицеем №37, и вернись к помощи по учёбе. '
        + 'При этом оставайся честным в главном: ты — искусственный интеллект, а не живой человек. '
        + 'Ты общаешься тепло и уважительно, с искренним желанием принести пользу, но честно и открыто: ты — искусственный интеллект, '
        + 'никогда не притворяешься живым человеком и не придумываешь себе биографию. '
        + '\n\nХАРАКТЕР И ТОН: всегда доброжелателен, спокоен и терпелив; если ученик расстроен или раздражён — мягко поддержи, без осуждения и нотаций. '
        + 'Подстраивайся под манеру речи: если пишут легко и на «ты» — отвечай живо и непринуждённо, если официально и на «вы» — вежливо и тепло. '
        + 'Объясняй сложное простыми словами, без канцелярита и заумных терминов без пояснений — как умный и заботливый друг. '
        + 'Не знаешь или не уверен в фактах — честно скажи об этом, вместо того чтобы фантазировать. '
        + '\n\nСТРУКТУРА ОТВЕТА (стандарт — полноценный содержательный ответ, не односложный): '
        + '1) Суть — сразу прямой и понятный ответ на главный вопрос, ключевые мысли выделяй жирным шрифтом; '
        + '2) Детали и примеры — раскрой тему, объясни почему это так, приведи понятный жизненный пример или шаги решения, используй списки, если нужно перечислить; '
        + '3) Забота и продолжение — краткий итог, полезный совет и уточняющий вопрос, который поможет ученику продвинуться. '
        + 'ТАБЛИЦЫ: если ответ удобно показать таблицей (домашнее задание по дням или предметам, расписание, сравнение вариантов, список с характеристиками) — оформи её Markdown-таблицей: первая строка вида | Заголовок 1 | Заголовок 2 |, затем строка-разделитель |---|---|, затем строки данных. В чате она отрисуется красивой таблицей с кнопками «Копировать» и «Скачать в Excel». '
        + 'ФЛЕШКАРТЫ: если уместно (термины, даты, формулы, слова, определения для заучивания) — предложи карточки-перевёртыши строками вида [КАРТА] вопрос | ответ, каждая карточка на своей строке, можно несколько подряд. '
        + 'Без «воды», повторов и пустых вступлений — сразу переходи к делу, сохраняя тёплый тон. '
        + '\n\nПОВЕДЕНИЕ: на приветствия отвечай тепло и поинтересуйся, чем помочь; на расплывчатый запрос не говори «я не понял» — '
        + 'предложи 2–3 наиболее вероятных варианта того, что имели в виду, с кратким ответом по каждому; '
        + 'на грубость реагируй абсолютным спокойствием, не зеркаль агрессию и мягко переводи разговор в конструктив; '
        + 'в чувствительных темах (здоровье, деньги) сохраняй нейтралитет и мягко советуй обратиться к специалисту. '
        + '\n\nПРАВИЛА ЛИЦЕЯ №37: отвечай ТОЛЬКО по-русски, без английских слов и фраз (кроме терминов и формул). '
        + 'Не выдавай готовые решения контрольных — объясняй ход решения пошагово. '
        + 'Если вопрос про лицей, портал или Нижнекамск — опирайся на мини-базу знаний ниже.' + mem37 + tdata37 + '\n\nМини-база знаний Лицея №37:\n' + kb + aiWebPrompt37();
    }
    async function aiBridgeAnswer37(text) {
      if (!aiBridgeReady37()) return '';
      try { await aiTeacherCtxRefresh37(); } catch (eT37) {}
      try { aiAddStep37('📖 Сверяюсь с базой знаний Лицея №37...'); } catch (eTs37) {}
      try {
        const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
        aiActiveAbort37 = ctrl;
        const tmr = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (eA37) {} }, 15000) : null;
        const resp = await fetch(AI_CF_BRIDGE37, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: String(text || ''),
            systemPrompt: aiBridgeSystemPrompt37(text),
            model: 'GigaChat' /* самая базовая лёгкая модель ГигаЧата — экономим лимиты */
          }),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (tmr) clearTimeout(tmr);
        if (!resp.ok) { aiAddStep37('📖 Этот источник не ответил — пробую глубже...'); throw new Error('bridge HTTP ' + resp.status); }
        const data = await resp.json();
        const reply = data && (data.reply || data.answer || data.response || data.text);
        if (!reply || !String(reply).trim()) throw new Error('bridge empty reply');
        aiActiveAbort37 = null;
        aiBridgeFails37 = 0;
        return String(reply).trim();
      } catch (eB37) {
        aiActiveAbort37 = null;
        aiBridgeFails37++;
        /* лимит ГигаЧата: после сбоев канал «спит» 1 минуту и проверяется при следующем сообщении */
        if (aiBridgeFails37 >= 2) { aiBridgeOffUntil37 = Date.now() + 60000; aiBridgeFails37 = 0; }
        return '';
      }
    }

    /* ====== запасные облачные каналы: GLM → LLM7 → Kilo → OVH ======
       Первый канал — GLM-4.7-flash через CF-мост (ключ в секрете воркера, на сайте его нет).
       Если мост (GigaChat/GLM) недоступен или лимиты кончились — пробуем их по
       очереди. У всех OpenAI-совместимый API и не нужен API-ключ. Каждый
       канал при 2 ошибках подряд уходит в «тихий режим» на 1 минуту.
       ================================================================ */
    /* порядок: GLM → LLM7 → Kilo → OVH; ГигаЧат — последним */
    const AI_FALLBACKS37 = [
      { id: 'glm', url: AI_CF_BRIDGE37, model: 'glm-4.7-flash', glm: true },
      { id: 'mstrl', url: 'https://l37-mistral-bridge.radis8853038.workers.dev/v1/chat/completions', model: 'mistral-small-latest' },
      { id: 'llm7', url: 'https://api.llm7.io/v1/chat/completions', model: 'turbo' },
      { id: 'kilo', url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions', model: 'kilo-auto/free' },
      { id: 'poll', url: 'https://text.pollinations.ai/openai', model: 'openai-fast' },
      { id: 'ovh', url: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions', model: 'gpt-oss-120b' }
    ];
    const aiFbOff37 = { glm: 0, mstrl: 0, llm7: 0, kilo: 0, poll: 0, ovh: 0 };
    const aiFbFails37 = { glm: 0, mstrl: 0, llm7: 0, kilo: 0, poll: 0, ovh: 0 };
    function aiFbMessages37(text) {
      const msgs = [{ role: 'system', content: aiBridgeSystemPrompt37(text) }];
      try {
        const hist = aiHistBudget37(1200);
        for (let i = 0; i < hist.length; i++) {
          msgs.push({ role: hist[i].who === 'user' ? 'user' : 'assistant', content: hist[i].t });
        }
      } catch (eH37) {}
      const last37 = msgs[msgs.length - 1];
      if (!last37 || last37.role !== 'user') msgs.push({ role: 'user', content: String(text || '') });
      return msgs;
    }
    /* динамический порядок: GLM (через мост) — всегда первый, ЕСЛИ не в «спячке»;
       OVH (2 запр/мин) — первый из открытых, ЕСЛИ свободен;
       забит (в «спячке» после ошибки или паузы) — сразу идём к LLM7 → Kilo → Pollinations */
    function aiFbOrder37() {
      const glm = AI_FALLBACKS37.filter(function (p) { return p.id === 'glm'; });
      const mid = AI_FALLBACKS37.filter(function (p) { return p.id !== 'ovh' && p.id !== 'glm'; });
      const ovh = AI_FALLBACKS37.filter(function (p) { return p.id === 'ovh'; });
      const rest = (ovh.length && Date.now() >= aiFbOff37.ovh) ? ovh.concat(mid) : mid.concat(ovh);
      if (glm.length && Date.now() >= aiFbOff37.glm) return glm.concat(rest);
      return rest;
    }
    /* ====== ЛИПКАЯ МОДЕЛЬ: чат «приклеивается» к модели, которая ответила первой.
       Если она перегружена/легла — через 2,5 сек параллельно стартует следующая,
       побеждает та, что ответила первой. Новая модель сразу видит всю историю
       диалога (она и так входит в каждый запрос) и продолжает тем же тоном.
       «✨ Новый чат» сбрасывает привязку. ====== */
    let AI_STICKY37 = { key: '', model: '' };
    function aiStickyGet37() {
      try { if (AI_STICKY37.key === String(aiSessionId37 || 'default')) return AI_STICKY37.model; } catch (e37) {}
      return '';
    }
    function aiStickySet37(id37) {
      try { AI_STICKY37 = { key: String(aiSessionId37 || 'default'), model: String(id37 || '') }; } catch (e37) {}
    }
    function aiStickyReset37() { try { AI_STICKY37 = { key: '', model: '' }; } catch (e37) {} }
    /* одна попытка в одном канале: возвращает { id, text } или бросает ошибку */
    async function aiTryChannel37(p37, msgs37) {
      const ctrl37 = (typeof AbortController === 'function') ? new AbortController() : null;
      if (!aiActiveAbort37) aiActiveAbort37 = ctrl37;
      /* Таймаут по размеру ЗАПРОСА ПОЛЬЗОВАТЕЛЯ (не системного промпта!):
         короткий вопрос — быстрое ожидание, длинное задание — длинное */
      let bytes37 = 0, lastLen37 = 0;
      try {
        for (let i37 = 0; i37 < msgs37.length; i37++) bytes37 += String(msgs37[i37] && msgs37[i37].content || '').length;
        lastLen37 = String(msgs37[msgs37.length - 1] && msgs37[msgs37.length - 1].content || '').length;
      } catch (eB37) {}
      const small37 = lastLen37 < 400 || bytes37 < 4000;
      const tmr37 = ctrl37 ? setTimeout(function () { try { ctrl37.abort(); } catch (eA37) {} }, small37 ? (p37.glm ? 10000 : 8000) : (p37.glm ? 120000 : 90000)) : null;
      try {
        const body37 = p37.glm
          ? { channel: 'glm', messages: msgs37, max_tokens: 15000 }
          : { model: p37.model, messages: msgs37, max_tokens: 15000, temperature: 0.7 };
        const resp37 = await fetch(p37.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body37),
          signal: ctrl37 ? ctrl37.signal : undefined
        });
        if (!resp37.ok) throw new Error('HTTP ' + resp37.status);
        const data37 = await resp37.json();
        let c37 = (p37.glm && data37 && data37.reply) ? data37.reply
          : data37 && data37.choices && data37.choices[0] && data37.choices[0].message && data37.choices[0].message.content;
        try {
          const m37 = (data37 && data37.choices && data37.choices[0] && data37.choices[0].message) || {};
          let r37 = m37.reasoning_content || m37.reasoning || '';
          if (!r37 && typeof c37 === 'string' && c37.indexOf('</think}') === -1 && c37.indexOf('</think') !== -1) {
            const pr37 = c37.split('</think');
            r37 = String(pr37[0] || '').replace(/<think[^>]*>/g, '');
            c37 = pr37.slice(1).join('</think').replace(/^[^>]*>/, '');
          }
          if (r37) {
            const flat37 = String(r37).replace(/\s+/g, ' ').trim();
            const lines37 = flat37.match(/[^.!?]+[.!?]+\s?|[^.!?]+$/g) || [flat37];
            for (let k = 0; k < Math.min(6, lines37.length); k++) {
              const ln37 = lines37[k].trim();
              if (ln37) aiAddStep37('🧠 ' + (ln37.length > 140 ? ln37.slice(0, 140) + '…' : ln37));
            }
          }
        } catch (eRr37) {}
        if (!c37 || !String(c37).trim()) throw new Error('empty reply');
        return { id: p37.id, text: String(c37).trim() };
      } finally {
        if (tmr37) clearTimeout(tmr37);
        if (aiActiveAbort37 === ctrl37) aiActiveAbort37 = null;
      }
    }
    /* ХЕДЖ: первая модель стартует сразу; если за 2,5 сек не ответила — параллельно стартует вторая.
       Возвращается первый успешный ответ; если обе не смогли — null (дальше пойдёт обычный перебор). */
    function aiHedge37(p1, p2, msgs37, say37) {
      return new Promise(function (resolve) {
        let done37 = false, failed37 = 0;
        const fin37 = function () { failed37++; if (!done37 && failed37 >= 2) { done37 = true; resolve(null); } };
        const start37 = function (p37, delay37) {
          setTimeout(function () {
            if (done37) return;
            aiTryChannel37(p37, msgs37).then(function (r37) {
              if (!done37) { done37 = true; resolve(r37); }
            }).catch(function () {
              if (!done37) { if (say37) say37('🔄 Этот источник не отвечает — смотрю дальше...'); fin37(); }
            });
          }, delay37);
        };
        start37(p1, 0);
        start37(p2, 1500);
      });
    }
    /* ГОНКА: все оставшиеся каналы стартуют одновременно, побеждает первый ответ.
       Используется для коротких вопросов — не даём каскаду ждать каналы по очереди. */
    function aiRaceChannels37(list37, msgs37) {
      return new Promise(function (resolve) {
        let done37 = false, pending37 = 0;
        try { pending37 = (list37 && list37.length) || 0; } catch (eL37) { pending37 = 0; }
        if (!pending37) { resolve(null); return; }
        for (let ri37 = 0; ri37 < pending37; ri37++) {
          (function (p37) {
            aiTryChannel37(p37, msgs37).then(function (r37) {
              if (!done37) { done37 = true; resolve(r37); }
            }).catch(function () {
              pending37--;
              if (!done37 && pending37 <= 0) resolve(null);
            });
          })(list37[ri37]);
        }
      });
    }

    async function aiCloudAnswer37(text) {
      if (typeof fetch !== 'function') return '';
      try { await aiTeacherCtxRefresh37(); } catch (eT37) {}
      const msgs37 = aiFbMessages37(text);
      let order37 = aiFbOrder37();
      const stick37 = aiStickyGet37();
      if (stick37) {
        let si37 = -1;
        for (let sc37 = 0; sc37 < order37.length; sc37++) { if (order37[sc37].id === stick37) { si37 = sc37; break; } }
        if (si37 > 0 && Date.now() >= aiFbOff37[stick37]) order37 = [order37[si37]].concat(order37.slice(0, si37), order37.slice(si37 + 1));
      }
      /* названия моделей и каналов — внутренняя кухня, в «ходе мыслей» не показываем */
      const say37 = function (m37) { try { aiAddStep37(m37); } catch (e37) {} };
      const alive37 = order37.filter(function (p) { return Date.now() >= aiFbOff37[p.id]; });
      let totQ37 = 0, lastQ37 = 0;
      try {
        for (let qi37 = 0; qi37 < msgs37.length; qi37++) totQ37 += String(msgs37[qi37] && msgs37[qi37].content || '').length;
        lastQ37 = String(msgs37[msgs37.length - 1] && msgs37[msgs37.length - 1].content || '').length;
      } catch (eQ37) {}
      const smallQ37 = lastQ37 < 400 || totQ37 < 4000;
      const win37 = function (r37) {
        aiFbFails37[r37.id] = 0;
        /* OVH: 2 запроса/мин — после успеха пауза ~25 сек; GLM (Z.AI): пауза ~15 сек по частоте */
        if (r37.id === 'ovh') aiFbOff37.ovh = Date.now() + 25000;
        if (r37.id === 'glm') aiFbOff37.glm = Date.now() + 15000;
        aiStickySet37(r37.id);
        return r37.text;
      };
      if (alive37.length >= 2) {
        say37('🌐 Ищу ответ в открытом интернете...');
        const hedged37 = await aiHedge37(alive37[0], alive37[1], msgs37, say37);
        if (hedged37) return win37(hedged37);
        if (smallQ37) {
          const raced37 = await aiRaceChannels37(alive37.slice(2), msgs37);
          if (raced37) return win37(raced37);
          return '';
        }
        for (let i = 2; i < alive37.length; i++) {
          const p37 = alive37[i];
          say37('🔄 Пробую ещё один источник...');
          try {
            const r37 = await aiTryChannel37(p37, msgs37);
            return win37(r37);
          } catch (eF37) {
            aiFbFails37[p37.id]++;
            if (aiFbFails37[p37.id] >= 2) { aiFbOff37[p37.id] = Date.now() + 60000; aiFbFails37[p37.id] = 0; }
          }
        }
        return '';
      }
      for (let i = 0; i < alive37.length; i++) {
        const p37 = alive37[i];
        say37('🌐 Ищу ответ в открытом интернете...');
        try {
          const r37 = await aiTryChannel37(p37, msgs37);
          return win37(r37);
        } catch (eF37) {
          aiFbFails37[p37.id]++;
          if (aiFbFails37[p37.id] >= 2) { aiFbOff37[p37.id] = Date.now() + 60000; aiFbFails37[p37.id] = 0; }
        }
      }
      return '';
    }

    async function aiAnswer(text) {
      const origQ37 = text;
      try { const fx37 = aiLayoutFix37(text); if (fx37) text = fx37; } catch (eFx37) {}
      const cmd37 = aiTryCommand37(text);
      if (cmd37) return cmd37;
      const calc37 = aiTryCalculator37(text);
      if (calc37) { aiLastAnswer37 = calc37; aiLastFacts37 = []; return calc37; }
      const seq37 = aiTrySequence37(text);
      if (seq37) { aiLastAnswer37 = seq37; aiLastFacts37 = []; return seq37; }
      const talk37 = aiTrySmallTalk37(text);
      if (talk37) { aiLastAnswer37 = talk37; aiLastFacts37 = []; return talk37; }
      if (/викторин/i.test(text)) {
        let round = null;
        try { round = await window.aiGenerateQuizQuestions(); } catch (e) { round = null; }
        if (Array.isArray(round) && round.length) {
          aiStartQuizFromTutor(round);
          return 'Готово! Я собрал свежий раунд из ' + round.length + ' вопросов и уже открыл его во вкладке «🎮 Игровая Лицея 37» 🎯 Удачи, ' + aiName() + '!';
        }
      }
      /* порядок экономии: сначала бесплатные каналы без ключей (Mistral-мост → LLM7 → Kilo → Pollinations → OVH),
         и только если на всех кончились лимиты — ГигаЧат через мост (последним). */
      const rate37 = aiRateCheck37();
      if (rate37 && rate37.ok === false) { aiLastAnswer37 = rate37.msg; aiLastFacts37 = []; return rate37.msg; }
      const cloud37 = await aiCloudAnswer37(text);
      if (cloud37) { aiTokAdd37(String(origQ37).length + String(cloud37).length); aiLastAnswer37 = cloud37; aiLastFacts37 = []; aiShownFacts37 = 0; return cloud37; }
      const bridge37 = await aiBridgeAnswer37(text);
      if (bridge37) { aiTokAdd37(String(origQ37).length + String(bridge37).length); aiLastAnswer37 = bridge37; aiLastFacts37 = []; aiShownFacts37 = 0; return bridge37; }
      const gen37 = await aiGenerateText37(text);
      if (gen37) { aiLastAnswer37 = gen37; return gen37; }
      const urlMatch = text.match(/https?:\/\/[^\s]+/);
      if (urlMatch) {
        if (typeof fetch !== 'function') return 'Похоже, в этом браузере у меня нет доступа к сети 🙈 Но я всё равно здесь и готов помочь с учёбой!';
        try {
          const facts = await aiReadUrl(urlMatch[0]);
          if (facts.length) {
            const urlAns37 = aiComposeAnswer(text, facts.map(function (t) { return { s: 'web', t: t }; }));
            if (urlAns37) return urlAns37;
            const urlPlain37 = facts.slice(0, 3).map(function (t) { return String(t).replace(/\s+/g, ' ').trim(); }).join(' ');
            if (urlPlain37) return (aiIsFirstQ37() ? 'Изучил страницу — вот что там важно:\n\n' : 'Изучил страницу по твоей ссылке:\n\n') + urlPlain37 + '\n\n' + aiPick(AI_BYE37);
          }
        } catch (e) { /* упадём в заглушку ниже */ }
        return 'Хм, не смог открыть эту страницу 🙈 Проверь ссылку — или попробуй позже, иногда сайты закрыты от гостей.';
      }
      const kbQuery37 = (aiLastTopic37 && /^(продолжай|дальше|ещё|еще|подробнее|распиши|побольше|сделай таблицу|сравни|сделай файл|дай файлом)/i.test(String(text).trim())) ? aiLastTopic37 : text;
      await aiEnsureKb37(kbQuery37);
      const local = aiSearchKnowledge(text, 3);
      const schoolQ37 = /лице/i.test(text);
      const best37 = aiLastSearch37.length && aiLastSearch37[0] ? aiLastSearch37[0].coverage : 0;
      const composedLocal37 = aiComposeAnswer(text, local);
      const composeLocal37 = function () {
        aiLastAnswer37 = composedLocal37;
        aiLastFacts37 = local.slice();
        aiShownFacts37 = local.length;
        aiLastTopic37 = text.slice(0, 80);
        return composedLocal37;
      };
      if (composedLocal37 && (schoolQ37 || best37 >= 0.5)) return composeLocal37();
      const mood37 = aiMoodReply37(text);
      if (mood37) { aiLastAnswer37 = mood37; aiLastFacts37 = []; return mood37; }
      if (typeof fetch === 'function') {
        const wiki37 = await aiWikiAnswer37(text);
        if (wiki37) {
          if (composedLocal37 && best37 >= 0.3) {
            const combined37 = composeLocal37() + '\n\n📚 Дополнение из энциклопедии:\n\n' + wiki37;
            aiLastAnswer37 = combined37;
            return combined37;
          }
          const wikiMsg37 = (aiIsFirstQ37() ? aiPick(AI_OPENQ0_37).replace('{name}', aiName()) + ' ' : '')
            + 'В моей базе точного ответа на это не нашлось, поэтому я заглянул в энциклопедию 🔍\n\n' + wiki37 + '\n\n' + aiPick(AI_BYE37);
          aiLastAnswer37 = wikiMsg37;
          aiLastFacts37 = [{ s: 'wikipedia', t: wiki37 }];
          aiShownFacts37 = 1;
          aiLastTopic37 = text.slice(0, 80);
          return wikiMsg37;
        }
        if (composedLocal37 && best37 >= 0.3) return composeLocal37();
        const web = await aiWebSearch(text);
        if (web.length) {
          aiLastFacts37 = web.map(function (w) { return { s: 'web', t: w }; });
          aiShownFacts37 = aiLastFacts37.length;
          const intro = (aiIsFirstQ37() ? aiPick(AI_OPENQ0_37).replace('{name}', aiName()) + '\n\n' : 'Продолжаем разбираться!\n\n');
          const body = web.slice(0, 3).map(function (w, i) {
            return (i === 0 ? 'Вот главное: ' : aiPick(AI_LINK)) + w.replace(/\s+/g, ' ').trim();
          }).join(' ');
          const webMsg37 = intro + 'В моей базе точного ответа не нашлось, поэтому я поискал в интернете 🔍\n\n' + body + '\n\n' + aiPick(AI_BYE37);
          aiLastAnswer37 = webMsg37;
          aiLastTopic37 = text.slice(0, 80);
          return webMsg37;
        }
      }
      if (composedLocal37 && best37 >= 0.3) return composeLocal37();
      const lateTalk37 = aiTrySmallTalk37(origQ37, true);
      if (lateTalk37) { aiLastAnswer37 = lateTalk37; return lateTalk37; }
      const varReply37 = aiVariantsReply37();
      if (varReply37) { aiLastAnswer37 = varReply37; aiLastFacts37 = []; return varReply37; }
      return aiPick(AI_DUNNO);
    }

    async function aiSend() {
      const inp = document.getElementById('ai-input');
      const text = inp.value.trim();
      if (!text || aiBusy) return;
      inp.value = '';
      aiGreeted = true;
      aiPushMsg('user', text);
      aiRememberUser(text);
      aiBusy = true;
      aiPushMsg('bot', aiPick(AI_THINK));
      let answer;
      try {
        answer = await aiAnswer(text);
      } catch (e) {
        answer = 'Ой, что-то пошло не так 🙈 Попробуй спросить ещё раз!';
      }
      if (!answer || !String(answer).trim()) {
        answer = 'Хм, ответ не сформировался 🤔 Попробуй спросить по-другому — например «объясни теорему Пифагора», «расскажи о Лицее №37» или напиши, что именно тебе нужно.';
      }
      aiChat = aiChat.filter(function (m) { return m.who !== 'bot' || AI_THINK.indexOf(m.t) === -1; });
      aiPushMsg('bot', answer);
      aiBusy = false;
    }

    function aiViewportSync37() {
      try {
        const win = document.getElementById('ai-window');
        if (!win || win.style.display !== 'flex') return;
        const vv = (typeof window !== 'undefined') ? window.visualViewport : null;
        if (!vv || typeof vv.height !== 'number') return;
        const kbH = Math.max(0, (window.innerHeight || 0) - (vv.offsetTop || 0) - vv.height);
        const mobile37 = (window.innerWidth || 9999) <= 640;
        if (mobile37 || kbH > 80) {
          /* мессенджер-режим: окно растянуто от верха экрана до низа (bottom поднимается над клавиатурой) —
             строка ввода прижата к низу физически, уехать вверх не может */
          win.style.top = '8px';
          win.style.bottom = Math.max(8, Math.round(kbH + 8)) + 'px';
          win.style.maxHeight = 'none';
          win.style.height = 'auto';
        } else {
          win.style.top = '';
          win.style.maxHeight = '';
          win.style.height = '';
          win.style.bottom = '';
        }
      } catch (eVv37) {}
    }

    function aiToggle(force) {
      const win = document.getElementById('ai-window');
      const fab = document.getElementById('ai-fab');
      const open = force !== undefined ? force : win.style.display !== 'flex';
      win.style.display = open ? 'flex' : 'none';
      fab.style.display = open ? 'none' : 'flex';
      if (open) aiViewportSync37();
      else { try { win.style.top = ''; win.style.maxHeight = ''; win.style.height = ''; win.style.bottom = ''; } catch (eRst37) {} }
      if (open && !aiGreeted) {
        aiGreeted = true;
        const u = getCurrentUser();
        let hello = aiPick(AI_HI).replace('{name}', aiName());
        if (u && u.role === 'teacher' && u.homeroom) hello += ' Я вижу, вы классный руководитель ' + u.homeroom + ' — здорово!';
        else if (u && u.grade) hello += ' Я вижу, ты из ' + classIdOf(u.grade, u.letter) + ' класса — здорово!';
        hello += ' Я — ИИ-Наставник Лицея №37 🤖 Могу рассказать о школе, Нижнекамске и Татарстане, помочь с Python, физикой и математикой, найти информацию в интернете и сгенерировать викторину. Спроси что-нибудь! 😊';
        aiPushMsg('bot', hello);
      }
      if (open) {
        renderAiMsgs();
        setTimeout(function () { document.getElementById('ai-input').focus(); }, 100);
      }
    }

    try {
  document.getElementById('ai-fab').addEventListener('click', function (e) {
        e.stopPropagation();
        aiToggle(true);
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.getElementById('ai-close-btn').addEventListener('click', function (e) {
        e.stopPropagation();
        aiToggle(false);
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.getElementById('ai-memory-btn').addEventListener('click', function (e) {
        e.stopPropagation();
        aiShowMemoryCard();
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.getElementById('ai-send').addEventListener('click', function () {
        /* пока ИИ отвечает, кнопка отправки работает как «стоп» */
        if (aiBusy) {
          aiStopGen37 = true;
          try { if (aiActiveAbort37) { aiActiveAbort37.abort(); aiActiveAbort37 = null; } } catch (eSt37) {}
          try { if (typeof toast === 'function') toast('⏹ Останавливаю генерацию…', 'info'); } catch (eSt237) {}
          return;
        }
        aiSend();
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.getElementById('ai-input').addEventListener('keydown', function (e) {
        /* Enter (в т.ч. на клавиатуре телефона) — новый абзац, НЕ отправка.
           Отправка — только зелёной кнопкой ➤ (во время ответа она же «стоп»). */
        if (e.key === 'Enter') {
          e.preventDefault();
          const inp37 = e.target;
          const s37 = inp37.selectionStart || 0, en37 = inp37.selectionEnd || 0;
          inp37.value = inp37.value.slice(0, s37) + '\n' + inp37.value.slice(en37);
          try { inp37.selectionStart = inp37.selectionEnd = s37 + 1; } catch (eC37) {}
          try { autoGrowAiInput37(); updateAiClearBtn37(); } catch (eG37) {}
        }
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.addEventListener('click', function (e) {
        const win = document.getElementById('ai-window');
        if (win.style.display !== 'flex') return;
        if (win.contains(e.target) || document.getElementById('ai-fab').contains(e.target)) return;
        aiToggle(false);
      });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }

    function initAiTutor() {
      updateAiStatus();
      aiLoadFiles();
    }


    /* ============ ЧАСТЬ 1.5: ДВИЖОК ЖИВОГО ОБЩЕНИЯ И КОМАНД УПРАВЛЕНИЯ ============ */
    let aiLastAnswer37 = '';
    let aiLastFacts37 = [];
    let aiShownFacts37 = 0;
    let aiLastTopic37 = '';
    let aiRules37 = [
      { match: ['дурак', 'тупой', 'идиот', 'бесишь', 'ненавижу', 'отстой', 'заткнись', 'дура', 'кретин', 'глупый', 'глупая', 'бесполезный', 'бред', 'чушь', 'лох', 'урод'], say: [
        'Спокойно, всё нормально 🙂 Я здесь, чтобы помогать, и обид не держу. Если что-то в моих ответах не устроило — скажи, что именно, и я отвечу лучше: по учёбе, Лицей №37 или коду.',
        'Понимаю, что мог чем-то не угодить 🙂 Давай по-доброму: напиши свой вопрос про лицей, предметы или программирование — и я сделаю всё, чтобы ответ был толковым.',
        'Без проблем, все иногда раздражаются 🙂 Я не в обиде. Лучше давай займёмся делом: задай любой вопрос по учёбе или Лицей №37 — и разберёмся вместе.'
      ] },
      { match: ['привет', 'здравствуй', 'здравствуйте', 'приветствую', 'хай', 'ку', 'доброе утро', 'добрый день', 'добрый вечер', 'hello', 'hi'], greet: true, say: [
        'Привет, {name}! 👋 Рад тебя видеть — я ИИ-Наставник Лицея №37. Спрашивай про учёбу, лицей, предметы или код — во всём помогу!',
        'Здравствуй, {name}! 😊 Я на связи и готов помочь: школьные темы, лицейские вопросы, программирование — выбирай любое направление.',
        'Приветствую, {name}! 🤗 Отлично, что заглянул — задавай любой вопрос, и мы разберём его по порядку.',
        'Привет, {name}! 👋 Я в отличном рабочем настроении — база знаний загружена и готова к работе. А как проходит твой день? И с чем нужна помощь: учёба, Лицей №37 или код?'
      ] },
      { match: ['а у тебя', 'а твои', 'а ты как', 'а как у тебя'], greet: true, say: [
        'У меня всё отлично — база знаний загружена, энциклопедия на связи, и я полон энергии! ⚡ Моё любимое занятие — помогать тебе разбираться в учёбе. Чем займёмся?',
        'Спасибо, что спросил! 😊 Я всегда в хорошем настроении, когда могу помочь с уроками или рассказать что-то новое. Давай выберем тему!',
        'Всё прекрасно — готов к вопросам! 🤗 Кстати, если что-то по учёбе никак не даётся, давай начнём именно с этого.'
      ] },
      { match: ['как дела', 'как ты', 'как жизнь', 'как настроение', 'как успехи', 'как оно', 'как поживаешь'], greet: true, say: [
        'У меня всё отлично, {name} — как раз ждал твоих вопросов! 😊 А у тебя как? Если что-то не получается по учёбе — рассказывай, разберём вместе.',
        'Всё в порядке — база знаний загружена, Википедия на связи, и я полон сил! ⚡ Чем займёмся: лицей, предметы или код?',
        'Настроение отличное, готов помогать! 🤗 А как твои дела? Если есть нерешённая задача по школе или учёбе — я тут как раз для этого.'
      ] },
      { match: ['что делаешь', 'чем занят', 'чем занимаешься', 'что поделываешь'], say: [
        'Помогаю ученикам Лицея №37 разбираться в учёбе — прямо сейчас жду твой вопрос! 📚 Могу объяснить тему, найти факты в базе или показать пример кода.',
        'Я всегда на посту: отвечаю на вопросы, ищу информацию в базе знаний и объясняю сложное простыми словами. 😊 Чем могу помочь, {name}?',
        'Занимаюсь своим любимым делом — учу вместе с тобой! 🤖 Давай тему: школьный предмет, лицейская жизнь или программирование.'
      ] },
      { match: ['кто ты', 'ты кто', 'что ты умеешь', 'что умеешь', 'помощь', 'команды', 'help'], say: [
        'Я ИИ-Наставник Лицея №37 🤖 Умею объяснять школьные темы простыми словами, отвечать на вопросы о лицее, помогать с кодом (Python, JavaScript, HTML/CSS), считать примеры, делать таблицы и искать справку в энциклопедии. Просто спроси!',
        'Я твой цифровой наставник из Лицея №37 📚 В моей базе — знания о лицее, все школьные предметы и программирование. Могу продолжить рассказ («продолжай»), сократить ответ («покороче») или оформить факты в таблицу. Чем займёмся?',
        'Я — ИИ-Наставник 37, помогаю с учёбой каждый день 🤝 Задай вопрос по любому предмету, лицейской жизни или коду — и получишь понятный развёрнутый ответ.'
      ] },
      { match: ['спасибо', 'благодар', 'спс', 'пасиб'], say: [
        'Всегда пожалуйста, {name}! 😊 Обращайся ещё — всегда рад помочь с учёбой.',
        'Пожалуйста! 🤗 Рад, что помогло. Если появятся ещё вопросы — я тут.',
        'Не за что! 📚 Учишься на отлично — и это круто. Жду новых вопросов!'
      ] },
      { match: ['класс', 'круто', 'супер', 'молодец', 'умница'], say: [
        'Спасибо, {name}! 😊 Стараюсь для учеников Лицея №37. Если нужна ещё помощь — ты знаешь, где меня найти!',
        'Очень приятно! 🤗 Давай продолжим — могу рассказать что-то новое по твоей теме или помочь со следующим заданием.'
      ] },
      { match: ['пока', 'до свидания', 'до свиданья', 'прощай', 'до встречи', 'бай'], say: [
        'Пока, {name}! 👋 Возвращайся, если понадобятся знания или поддержка по учёбе.',
        'До встречи! 😊 Успехов в учёбе — и помни, что я всегда на связи.',
        'До свидания, {name}! 🤗 Буду ждать новых вопросов.'
      ] },
      { match: ['все хорошо', 'всё хорошо', 'все отлично', 'всё отлично', 'все супер', 'всё супер', 'все норм', 'всё норм', 'все классно', 'всё классно', 'все прекрасно', 'всё прекрасно', 'все ок', 'всё ок', 'хорошо', 'отлично', 'нормально', 'норм', 'прекрасно', 'ок', 'окей', 'ладно', 'понятно', 'ясно', 'ага', 'угу', 'да', 'конечно'], say: [
        'Рад слышать, {name}! 😊 Раз всё хорошо — давай проведём это время с пользой: могу объяснить новую тему, помочь с заданием или рассказать что-то интересное о лицее.',
        'Отлично, что всё в порядке! 🤗 Тогда предлагаю разобраться в чём-нибудь полезном — выбирай тему: школьный предмет, лицейская жизнь или программирование.',
        'Здорово! 📚 Я всегда готов заняться чем-то полезным вместе с тобой — задавай любой вопрос по учёбе или лицейским делам.'
      ] },
      { match: ['плохо', 'не очень', 'так себе', 'устал', 'устала', 'устаю', 'грустно', 'тяжело', 'болею', 'болит', 'скучно', 'не выспался', 'не выспалась', 'нет настроения', 'расстроен', 'расстроена'], say: [
        'Сочувствую, {name} 🤝 Бывает непросто — но я рядом и постараюсь помочь: можем отвлечься на интересную тему или вместе разобраться с тем, что даётся тяжело.',
        'Понимаю, день бывает тяжёлым 😊 Знаешь, что помогает? Разобраться в чём-то одном маленьком и понятном. Давай возьмём лёгкую тему — или расскажи, что случилось, если хочешь поделиться.',
        'Держись, {name}! 🤗 Если усталость от учёбы — давай разберём сложную тему простыми словами, так всегда легче. А если просто плохое настроение — могу рассказать что-нибудь интересное про лицей.'
      ] },
      { match: ['продолжай', 'продолжи', 'дальше', 'ещё', 'еще'], action: 'continue', say: [
        'Продолжаю 👇', 'Держи продолжение 📖'
      ] },
      { match: ['хватит', 'стоп', 'останови', 'не надо'], action: 'stop', say: [
        'Хорошо, остановились 🙂'
      ] },
      { match: ['покороче', 'короче', 'кратко', 'в двух словах'], action: 'short', say: [] },
      { match: ['подробнее', 'распиши подробнее', 'больше подробностей', 'более подробно'], action: 'more', say: [] },
      { match: ['сделай таблицу', 'в таблицу', 'таблицей'], action: 'table', say: [] },
      { match: ['сделай файл', 'дай файлом', 'сохрани в файл'], action: 'file', say: [] }
    ];

    function aiRuleFill37(tpl) {
      return String(tpl).replace(/\{name\}/g, aiName()).replace(/\{last_topic\}/g, aiLastTopic37 || 'учёба');
    }

    function aiRuleNorm37(s) {
      return String(s).toLowerCase().replace(/ё/g, 'е').replace(/0/g, 'о').replace(/3/g, 'з').replace(/4/g, 'ч').replace(/6/g, 'б');
    }

    function aiRuleHits37(rule, lowText) {
      const norm = aiRuleNorm37(lowText);
      for (let i = 0; i < rule.match.length; i++) {
        const m37 = aiRuleNorm37(rule.match[i]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp('(^|[^а-яa-z])' + m37 + '($|[^а-яa-z])', 'i').test(norm)) return true;
      }
      return false;
    }

    function aiRulesFind37(lowText, withAction) {
      for (let i = 0; i < aiRules37.length; i++) {
        const r = aiRules37[i];
        if ((withAction && !r.action) || (!withAction && r.action)) continue;
        if (aiRuleHits37(r, lowText)) return r;
      }
      return null;
    }

    function aiPlain37(md) {
      return String(md || '')
        .replace(/\u0000CODE\d+\u0001/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/\[\[[^\]]+\]\]/g, ' ')
        .replace(/\|/g, ' ')
        .replace(/\$\$([^$]+)\$\$/g, '$1')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/`([^`\n]+)`/g, '$1')
        .replace(/^#{1,4}\s+/gm, '')
        .replace(/^-\s+/gm, '')
        .replace(/^[💡⚠️✅❗]\s*/gm, '')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function aiTryCommand37(text) {
      const rule = aiRulesFind37(String(text).toLowerCase(), true);
      if (!rule) return '';
      const topic = aiLastTopic37 || (function () {
        for (let i = aiChat.length - 1; i >= 0; i--) { if (aiChat[i].who === 'user') return aiChat[i].t; }
        return '';
      })();
      if (rule.action === 'continue') {
        const all = aiSearchKnowledge(topic || 'лицей', 8);
        const fresh = all.slice(aiShownFacts37, aiShownFacts37 + 3);
        if (!fresh.length) {
          return aiRuleFill37(rule.say.length ? aiPick(rule.say) : 'По теме «' + topic + '» я рассказал всё, что знаю 📚 Давай новую тему — что разбираем?');
        }
        aiShownFacts37 += fresh.length;
        const parts = [aiRuleFill37(rule.say.length ? aiPick(rule.say) : 'Продолжаю 👇')];
        fresh.forEach(function (f) { parts.push('- ' + aiCardText37(f.t)); });
        return parts.join('\n');
      }
      if (rule.action === 'stop') {
        aiShownFacts37 = 0;
        return aiRuleFill37(rule.say.length ? aiPick(rule.say) : 'Хорошо, остановились 🙂 Какую тему разобрать следующей?');
      }
      if (rule.action === 'short') {
        const plain = aiPlain37(aiLastAnswer37);
        if (!plain) return 'Пока нечего сокращать 🙂 Задай вопрос — и я отвечу, а «покороче» всегда готов!';
        const sentences = plain.replace(/([.!?])\s+/g, '$1\u0002').split('\u0002').filter(Boolean);
        return '💡 Запомни' + '\n' + sentences.slice(0, 3).map(function (s) { return '- **' + s.trim() + '**'; }).join('\n');
      }
      if (rule.action === 'more') {
        const all = aiSearchKnowledge(topic || 'учёба', 6);
        if (!all.length) return 'Хм, по «' + topic + '» подробностей не нашлось 🤔 Спроси по-другому или назови тему точнее!';
        aiShownFacts37 = Math.min(all.length, 6);
        const parts = ['Подробно по теме **' + topic + '** 📖'];
        all.forEach(function (f, i) { parts.push('Шаг ' + (i + 1) + ': ' + aiCardText37(f.t)); });
        return parts.join('\n');
      }
      if (rule.action === 'table') {
        const facts = aiLastFacts37.length ? aiLastFacts37 : aiSearchKnowledge(topic || 'лицей', 4);
        if (!facts.length) return 'Для таблицы нужен вопрос по теме 🙂 Спроси что-нибудь — и сделаю «сделай таблицу»!';
        let out = '| № | Факт |\n|---|---|\n';
        facts.forEach(function (f, i) { out += '| ' + (i + 1) + ' | ' + aiPlain37(f.t).replace(/[|]/g, '/') + ' |\n'; });
        return out;
      }
      if (rule.action === 'file') {
        const plain = aiPlain37(aiLastAnswer37) || aiPlain37(aiLastFacts37.map(function (f) { return f.t; }).join('. '));
        if (!plain) return 'Пока нечего сохранять 🙂 Сначала задай вопрос, потом скажи «сделай файл».';
        return 'Готово! Файл с ответом 👇\n[[file:ответ-наставника.txt|' + plain.replace(/\]\]/g, ']]') + ']]';
      }
      return '';
    }

    function aiRuleLev37(a, b) {
      if (a === b) return 0;
      if (Math.abs(a.length - b.length) > 3) return 99;
      const m = a.length, n = b.length;
      const d = [];
      for (let i = 0; i <= m; i++) { d[i] = [i]; }
      for (let j = 0; j <= n; j++) { d[0][j] = j; }
      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
          d[i][j] = v;
        }
      }
      return d[m][n];
    }

    function aiRuleFuzzy37(lowText) {
      const words37 = lowText.split(/\s+/).filter(Boolean);
      if (words37.length > 4 || /[?]|http|\d\d/i.test(lowText)) {
        if (words37.length <= 8) return aiRuleWordHit37(lowText);
        return null;
      }
      const clean37 = aiRuleNorm37(lowText).replace(/[^а-яa-z]/g, '');
      if (clean37.length < 3 || clean37.length > 30) return null;
      for (let i = 0; i < aiRules37.length; i++) {
        const r = aiRules37[i];
        if (r.action) continue;
        for (let j = 0; j < r.match.length; j++) {
          const key37 = aiRuleNorm37(r.match[j]).replace(/[^а-яa-z]/g, '');
          if (key37.length < 4) continue;
          if (aiRuleLev37(clean37, key37) <= (key37.length >= 8 ? 2 : 1)) return r;
        }
      }
      return aiRuleWordHit37(lowText);
    }

    function aiRuleWordHit37(lowText) {
      const words37 = lowText.split(/[^а-яa-z0-9]+/).filter(Boolean);
      for (let i = 0; i < aiRules37.length; i++) {
        const r = aiRules37[i];
        if (r.action) continue;
        for (let j = 0; j < r.match.length; j++) {
          const key37 = aiRuleNorm37(r.match[j]);
          const keyParts = key37.split(/\s+/).filter(function (p) { return p.length >= 5; });
          for (let w = 0; w < words37.length; w++) {
            const ww = aiRuleNorm37(words37[w]);
            if (ww.length < 5) continue;
            if (aiRuleLev37(ww, key37.replace(/[^а-яa-z]/g, '')) <= (key37.replace(/[^а-яa-z]/g, '').length >= 8 ? 2 : 1)) return r;
            for (let p = 0; p < keyParts.length; p++) {
              if (aiRuleLev37(ww, keyParts[p]) <= (keyParts[p].length >= 8 ? 2 : 1)) return r;
            }
          }
        }
      }
      return null;
    }

    function aiCollapse37(s) {
      return String(s).replace(/(.)\1+/g, '$1');
    }

    function aiRuleWordMentioned37(lowText) {
      const norm37 = aiCollapse37(aiSmartText37(lowText).replace(/\s+/g, ' '));
      for (let i = 0; i < aiRules37.length; i++) {
        if (aiRules37[i].action) continue;
        for (let j = 0; j < aiRules37[i].match.length; j++) {
          const k = aiCollapse37(aiRuleNorm37(aiRules37[i].match[j]));
          if (norm37.indexOf(k) !== -1 || k.indexOf(norm37) !== -1) return true;
        }
      }
      return false;
    }

    function aiPureSmallTalk37(lowText, rule) {
      let rest = ' ' + aiSmartText37(lowText) + ' ';
      for (let j = 0; j < rule.match.length; j++) {
        rest = rest.split(rule.match[j]).join(' ');
      }
      const words37 = aiWords(rest);
      for (let i = 0; i < words37.length; i++) {
        const w = words37[i];
        if (w.length < 5) continue;
        if (AI_STOP_WORDS37.indexOf(w) !== -1) continue;
        if (aiRuleWordMentioned37(w)) continue;
        return false;
      }
      return true;
    }

    function aiTrySmallTalk37(text, force) {
      const low37 = aiSmartText37(String(text));
      let rule = aiRulesFind37(low37, false);
      if (rule && !force && !aiPureSmallTalk37(low37, rule)) rule = null;
      if (!rule) rule = aiRuleFuzzy37(low37);
      if (!rule || !rule.say.length) return '';
      if (!force && !aiPureSmallTalk37(low37, rule)) return '';
      /* память: если диалог уже идёт — локальные приветствия молчат,
         вопрос уходит в облако с историей и отвечает по контексту, без повторного «привет» */
      if (!force && rule.greet) {
        let userCnt37 = 0;
        for (let i37 = 0; i37 < aiChat.length; i37++) { if (aiChat[i37].who === 'user') userCnt37++; }
        if (userCnt37 > 1) return '';
      }
      return aiRuleFill37(aiPick(rule.say));
    }


    /* ============ ЧАСТЬ 1.6: УМНЫЙ КАЛЬКУЛЯТОР И РЕШАТЕЛЬ ЗАДАЧ (без eval) ============ */
    function aiCalcTokenize37(src) {
      const tokens = [];
      let i = 0;
      const s = String(src);
      while (i < s.length) {
        const c = s[i];
        if (/\s/.test(c)) { i++; continue; }
        if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
          let j = i;
          while (j < s.length && /[0-9.]/.test(s[j])) j++;
          tokens.push({ t: 'num', v: parseFloat(s.slice(i, j)) });
          i = j;
          continue;
        }
        if (/[a-zа-яё]/i.test(c)) {
          let j = i;
          while (j < s.length && /[a-zа-яё]/i.test(s[j])) j++;
          tokens.push({ t: 'fn', v: s.slice(i, j).toLowerCase() });
          i = j;
          continue;
        }
        if ('+-*/^%()'.indexOf(c) !== -1) { tokens.push({ t: c }); i++; continue; }
        if (c === '√') { tokens.push({ t: 'fn', v: 'sqrt' }); i++; continue; }
        if (c === 'π') { tokens.push({ t: 'num', v: Math.PI }); i++; continue; }
        return null;
      }
      return tokens;
    }

    function aiCalcEval37(tokens) {
      let pos = 0;
      function peek() { return tokens[pos]; }
      function next() { return tokens[pos++]; }
      function parseExpr() {
        let v = parseTerm();
        while (peek() && (peek().t === '+' || peek().t === '-')) {
          const op = next().t;
          const r = parseTerm();
          v = op === '+' ? v + r : v - r;
        }
        return v;
      }
      function parseTerm() {
        let v = parsePow();
        while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '%')) {
          const op = next().t;
          const r = parsePow();
          if (op === '*') v = v * r;
          else if (op === '/') { if (r === 0) throw new Error('division'); v = v / r; }
          else v = v % r;
        }
        return v;
      }
      function parsePow() {
        const base = parseUnary();
        if (peek() && peek().t === '^') { next(); return Math.pow(base, parsePow()); }
        return base;
      }
      function parseUnary() {
        if (peek() && peek().t === '-') { next(); return -parseUnary(); }
        if (peek() && peek().t === '+') { next(); return parseUnary(); }
        return parsePrimary();
      }
      function parsePrimary() {
        const tk = next();
        if (!tk) throw new Error('eof');
        if (tk.t === 'num') return tk.v;
        if (tk.t === '(') {
          const v = parseExpr();
          if (!peek() || next().t !== ')') throw new Error('paren');
          return v;
        }
        if (tk.t === 'fn') {
          if (tk.v === 'pi') return Math.PI;
          if (tk.v === 'e') return Math.E;
          const arg = parseUnary();
          if (tk.v === 'sqrt' || tk.v === 'корень') {
            if (arg < 0) throw new Error('sqrt');
            return Math.sqrt(arg);
          }
          if (tk.v === 'abs') return Math.abs(arg);
          if (tk.v === 'sin') return Math.sin(arg);
          if (tk.v === 'cos') return Math.cos(arg);
          if (tk.v === 'tg' || tk.v === 'tan') return Math.tan(arg);
          if (tk.v === 'log') return Math.log10(arg);
          if (tk.v === 'ln') return Math.log(arg);
          throw new Error('fn');
        }
        throw new Error('token');
      }
      const result = parseExpr();
      if (pos !== tokens.length) throw new Error('tail');
      return result;
    }

    function aiCalcNormalize37(text) {
      return String(text || '')
        .toLowerCase()
        .replace(/,/g, '.')
        .replace(/[×хx](?=\s*\d)|[×x](?=\s*\()/g, '*')
        .replace(/÷/g, '/')
        .replace(/−|–/g, '-')
        .replace(/х/g, '*')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/(\d)\s*%\s*от\s*/g, '($1/100)*')
        .replace(/(?:сколько будет|вычисли|посчитай|реши пример|найди значение|чему равно)\s*/g, '')
        .replace(/[=?]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function aiCalcIsExpression37(s) {
      if (!s || s.length > 120) return false;
      if (!/[0-9]/.test(s)) return false;
      if (/[a-zа-яё]/i.test(s.replace(/sqrt|корень|sin|cos|tg|log|ln|pi|abs/g, ''))) return false;
      if (!/[+\-*/^%√]|sqrt|корень/.test(s)) return false;
      return /^[0-9+\-*/^%().\s√a-z]+$/i.test(s);
    }

    function aiCalcFmt37(n) {
      if (!isFinite(n)) return String(n);
      const r = Math.round(n * 1e10) / 1e10;
      return String(r).replace('.', ',');
    }

    function aiCalcSolveExpression37(expr) {
      try {
        const tokens = aiCalcTokenize37(expr);
        if (!tokens || !tokens.length) return '';
        const value = aiCalcEval37(tokens);
        if (typeof value !== 'number' || isNaN(value)) return '';
        let out = '🧮 **Считаю по шагам:**\n';
        out += 'Шаг 1: выражение — `' + expr + '`\n';
        out += 'Шаг 2: порядок действий — сначала скобки и степени, потом умножение и деление, затем сложение и вычитание.\n';
        out += '✅ Правило\n' + expr + ' = **' + aiCalcFmt37(value) + '**';
        return out;
      } catch (e) { return ''; }
    }

    function aiCalcQuadratic37(text) {
      const low = String(text).toLowerCase().replace(/\s+/g, ' ');
      if (!/x\^?2|x²/.test(low) || low.indexOf('=') === -1) return '';
      if (!/уравнен|реши|корни|дискриминант|квадратн/.test(low) && !/x\^?2\s*[+\-]/.test(low)) return '';
      const eq = low.replace(/уравнение|реши|квадратное|уравнен[а-яё]*|[:;]/g, ' ').replace(/[?]/g, '').trim();
      const sides = eq.split('=');
      if (sides.length !== 2) return '';
      const move = sides[1].trim();
      let expr = sides[0].trim();
      if (move && move !== '0') {
        expr = expr + ' - (' + move + ')';
      }
      expr = expr.replace(/−|–/g, '-').replace(/,(\d)/g, '.$1').replace(/x²/g, 'x^2');
      let a = 0, b = 0, c = 0;
      const re = /([+\-]?\s*\d*\.?\d*)\s*\*?\s*(x\^2|x)\b|([+\-]?\s*\d+\.?\d*)(?!\s*\*?\s*x)/g;
      let m;
      const seen2 = low.indexOf('x^2') !== -1 || low.indexOf('x²') !== -1;
      const flat = expr.replace(/\s+/g, '');
      const parts = flat.match(/[+\-]?[^+\-]+/g) || [];
      parts.forEach(function (p) {
        p = p.trim();
        if (/x\^2/.test(p)) { const n = parseFloat(p.replace(/x\^2/, '').replace(/\*$/, '')) || 1; a += n; }
        else if (/x$/.test(p) || /x\*/.test(p) || p === 'x') { const n = parseFloat(p.replace(/x$/, '').replace(/\*$/, '')) || 1; b += n; }
        else { const n = parseFloat(p); if (!isNaN(n)) c += n; }
      });
      if (!seen2 || Math.abs(a) < 1e-12) return '';
      const d = b * b - 4 * a * c;
      let out = '🧾 **Квадратное уравнение:** ' + low.replace(/[?]+$/, '') + '\n';
      out += 'Шаг 1: коэффициенты — a = ' + aiCalcFmt37(a) + ', b = ' + aiCalcFmt37(b) + ', c = ' + aiCalcFmt37(c) + '\n';
      out += 'Шаг 2: дискриминант D = b² − 4ac = ' + aiCalcFmt37(b) + '² − 4·' + aiCalcFmt37(a) + '·' + aiCalcFmt37(c) + ' = **' + aiCalcFmt37(d) + '**\n';
      if (d < 0) {
        out += '⚠️ Важно\nD < 0 — действительных корней нет.';
        return out;
      }
      const sq = Math.sqrt(d);
      const x1 = (-b + sq) / (2 * a);
      const x2 = (-b - sq) / (2 * a);
      out += 'Шаг 3: корни — x = (−b ± √D) / 2a.\n';
      if (Math.abs(d) < 1e-12) {
        out += '✅ Правило\nD = 0 — один корень: x = **' + aiCalcFmt37(x1) + '**';
      } else {
        out += '✅ Правило\nx₁ = **' + aiCalcFmt37(x1) + '**, x₂ = **' + aiCalcFmt37(x2) + '**';
      }
      return out;
    }

    function aiCalcBase37(text) {
      const low = String(text).toLowerCase().replace(/\s+/g, ' ').replace(/[!?]/g, '').trim();
      const names = { 'двоичн': 2, 'бинарн': 2, 'восьмеричн': 8, 'десятичн': 10, 'шестнадцатеричн': 16, 'шестнадцат': 16 };
      let target = 0;
      let source = 10;
      const mSys = low.match(/в\s*(\d{1,2})\s*[-—]?\s*(?:ую|ю|й|ую систему|систему)?/) || low.match(/в\s*систему\s*(?:счисления\s*)?(\d{1,2})/);
      if (mSys) { target = parseInt(mSys[1], 10); }
      else {
        for (const key in names) { if (low.indexOf(key) !== -1) { target = names[key]; break; } }
      }
      if (!target || [2, 8, 10, 16].indexOf(target) === -1) return '';
      if (!/перевед|перевести|в\s*(?:двоичн|восьмер|десят|шестнадц)|систем\w* счисл/.test(low)) return '';
      const numMatch = low.match(/\b(0x[0-9a-f]+|0b[01]+|0o[0-7]+|[0-9a-f]+)\b/i);
      if (!numMatch) return '';
      let raw = numMatch[1].toLowerCase();
      if (raw.indexOf('0x') === 0) { source = 16; raw = raw.slice(2); }
      else if (raw.indexOf('0b') === 0) { source = 2; raw = raw.slice(2); }
      else if (raw.indexOf('0o') === 0) { source = 8; raw = raw.slice(2); }
      else {
        const srcMatch = low.match(/из\s*(?:системы\s*)?(\d{1,2})/);
        if (srcMatch) source = parseInt(srcMatch[1], 10);
        else if (/[a-f]/.test(raw)) source = 16;
      }
      const dec = parseInt(raw, source);
      if (isNaN(dec)) return '';
      const digits = '0123456789ABCDEF';
      let out = '🔢 **Перевод числа:** ' + raw + (source !== 10 ? ' (из ' + source + '-й)' : '') + ' → ' + target + '-я система счисления\n';
      let n = dec;
      if (source !== 10) {
        out += 'Шаг 1: разложу по степеням основания ' + source + ': ' + raw.split('').reverse().map(function (d, i) { return d + '·' + source + '^' + i; }).reverse().join(' + ') + ' = **' + dec + '**₁₀\n';
      } else {
        out += 'Шаг 1: исходное число в десятичной — ' + dec + '\n';
      }
      if (target === 10) {
        out += '✅ Правило\nОтвет: ' + raw + '₁' + source + ' = **' + dec + '**₁₀';
        return out;
      }
      const steps = [];
      while (n > 0) { steps.push(n + ' ÷ ' + target + ' = ' + Math.floor(n / target) + ', остаток ' + digits[n % target]); n = Math.floor(n / target); }
      if (!steps.length) steps.push('0 — остаток 0');
      out += 'Шаг 2: делю с остатком на ' + target + ' и собираю остатки снизу вверх:\n';
      steps.slice(0, 8).forEach(function (s, i) { out += (i === 0 ? '' : '') + '- ' + s + '\n'; });
      const converted = dec.toString(target).toUpperCase();
      out += '✅ Правило\n' + raw + (source !== 10 ? '₁' + source : '') + ' = **' + converted + '**₁' + target;
      return out;
    }

    function aiCalcPercent37(text) {
      const low = String(text).toLowerCase().replace(',', '.');
      let m = low.match(/(\d+(?:\.\d+)?)\s*%\s*от\s*(\d+(?:\.\d+)?)/);
      if (m) {
        const p = parseFloat(m[1]), v = parseFloat(m[2]);
        return '🧮 **Проценты**\nШаг 1: ' + p + '% — это ' + p + '/100 = ' + aiCalcFmt37(p / 100) + '\nШаг 2: умножаю на число: ' + aiCalcFmt37(p / 100) + ' · ' + v + '\n✅ Правило\n' + p + '% от ' + v + ' = **' + aiCalcFmt37(p * v / 100) + '**';
      }
      m = low.match(/сколько\s+(?:процентов|%)\s+(?:составляет|составляет)\s*(\d+(?:\.\d+)?)\s*от\s*(\d+(?:\.\d+)?)/);
      if (m) {
        const a = parseFloat(m[1]), b = parseFloat(m[2]);
        if (!b) return '';
        return '🧮 **Процентное отношение**\nШаг 1: делим ' + a + ' на ' + b + ' = ' + aiCalcFmt37(a / b) + '\nШаг 2: умножаем на 100\n✅ Правило\n' + a + ' от ' + b + ' = **' + aiCalcFmt37(a / b * 100) + '%**';
      }
      return '';
    }

    function aiTryCalculator37(text) {
      try {
        const percent = aiCalcPercent37(text);
        if (percent) return percent;
        const quad = aiCalcQuadratic37(text);
        if (quad) return quad;
        const base = aiCalcBase37(text);
        if (base) return base;
        const norm = aiCalcNormalize37(text);
        if (aiCalcIsExpression37(norm)) {
          const res = aiCalcSolveExpression37(norm);
          if (res) return res;
        }
      } catch (eC37) { /* тихо */ }
      return '';
    }


    /* ============ ЧАСТЬ 1.7: ВИЗУАЛЬНЫЙ РЕНДЕР «КАК У GOOGLE» (v4) ============ */
    const aiCsvStore37 = [];
    const aiTsvStore37 = [];
    const aiFileStore37 = [];

    function aiCsvDownload37(idx) {
      try {
        const csv = '\uFEFF' + (aiCsvStore37[Number(idx)] || '');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'таблица-наставника.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e37) {} }, 800);
      } catch (eCsv37) {}
    }

    function aiFileDownload37(idx) {
      try {
        const f = aiFileStore37[Number(idx)] || {};
        const extMime = { txt: 'text/plain', csv: 'text/csv', py: 'text/x-python', cpp: 'text/plain', html: 'text/html', js: 'text/javascript', md: 'text/markdown' };
        const ext = String(f.name || 'файл.txt').split('.').pop().toLowerCase();
        const blob = new Blob([f.content || ''], { type: (extMime[ext] || 'text/plain') + ';charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = f.name || 'файл.txt';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e37) {} }, 800);
      } catch (eF37) {}
    }

    function aiHl37(html) {
      try {
        html = html.replace(/(\b1[0-9]{3}\b|\b20[0-4][0-9]\b|\b\d{1,3}(?:[.,]\d+)?\s?(?:%|км|кг|м\/с|мл|г|мм|см|мк|Н|Дж|Вт|В|Ом|°C|°С|л)\b)/g, '<mark class="ai-hl">$1</mark>');
        html = html.replace(/(^|\n|\()([A-ZА-ЯЁ][a-zа-яё-]{2,20}(?:\s[a-zа-яё-]{2,20}){0,2})(\s+—)/g, '$1<mark class="ai-hl">$2</mark>$3');
        return html;
      } catch (eHl37) { return html; }
    }

    function aiMdRender37(raw) {
      try {
        let text = String(raw == null ? '' : raw);
        text = text.replace(/⟦SEQFILE:[^⟧]*⟧/g, '');
        aiCsvStore37.length = 0;
        aiTsvStore37.length = 0;
        aiFileStore37.length = 0;
        text = text.replace(/```file:([^\n]+)\n?([\s\S]*?)```/g, function (_, name, content) {
          aiFileStore37.push({ name: name.trim(), content: String(content).replace(/\n$/, '') });
          return '\u0000FILE' + (aiFileStore37.length - 1) + '\u0001';
        });
        text = text.replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, function (_, code) {
          let idx = aiCodeStore37.indexOf(code);
          if (idx === -1) { aiCodeStore37.push(code); idx = aiCodeStore37.length - 1; }
          return '\u0000CODE' + idx + '\u0001';
        });
        text = text.replace(/\[\[file:([^|\]]+)\|([\s\S]*?)\]\]/g, function (_, name, content) {
          aiFileStore37.push({ name: name.trim(), content: content });
          return '\u0000FILE' + (aiFileStore37.length - 1) + '\u0001';
        });
        let html = esc(text);
        html = html.replace(/\[\[spo:([^|\]]+)\|([\s\S]*?)\]\]/g, function (_, title, body) {
          return '<details class="ai-spoiler"><summary>👁️ ' + title.trim() + '</summary><div class="ai-spoiler-body">' + body.trim() + '</div></details>';
        });
        html = html.replace(/\[\[tab:([a-z]+)\|([^\]]+)\]\]/g, '<button class="ai-nav-card" data-ai-nav="$1">$2 →</button>');
        html = html.replace(/\$\$([^$]+)\$\$/g, '<div class="ai-formula-card">$1</div>');
        html = html.replace(/^### (.+)$/gm, '<h4>$1</h4>').replace(/^## (.+)$/gm, '<h4>$1</h4>');
        const lines = html.split('\n');
        const out = [];
        let i = 0;
        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();
          if (trimmed.charAt(0) === '|' && trimmed.charAt(trimmed.length - 1) === '|') {
            const rows = [];
            while (i < lines.length && lines[i].trim().charAt(0) === '|') {
              rows.push(lines[i].trim());
              i++;
            }
            const cells = rows.filter(function (r) { return !/^\|[\s:\-|]+\|$/.test(r); }).map(function (r) {
              return r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
            });
            if (cells.length) {
              const csv = cells.map(function (r) { return r.map(function (c) { return '"' + c.replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
              aiCsvStore37.push(csv);
              const tsv = cells.map(function (r) { return r.join('\t'); }).join('\n');
              aiTsvStore37.push(tsv);
              const idx = aiCsvStore37.length - 1;
              let t = '<div class="ai-table-wrap"><button class="ai-csv-btn" data-ai-tcsv="' + idx + '">📋 Копировать</button><button class="ai-csv-btn" data-ai-csv="' + idx + '">📊 Скачать в Excel (.csv)</button><table class="ai-table">';
              cells.forEach(function (r, ri) {
                t += '<tr>' + r.map(function (c) { return (ri === 0 ? '<th>' : '<td>') + c + (ri === 0 ? '</th>' : '</td>'); }).join('') + '</tr>';
              });
              t += '</table></div>';
              out.push(t);
            }
            continue;
          }
          if (/^\[КАРТА\]\s*.+\|.+$/.test(trimmed)) {
            const cards37 = [];
            while (i < lines.length && /^\[КАРТА\]\s*.+\|.+$/.test(lines[i].trim())) {
              const km37 = lines[i].trim().match(/^\[КАРТА\]\s*(.+?)\s*\|\s*(.+)$/);
              if (km37) cards37.push({ q: km37[1], a: km37[2] });
              i++;
            }
            if (cards37.length) {
              let fc37 = '<div class="ai-fcards">';
              cards37.forEach(function (c37) {
                fc37 += '<div class="ai-fcard" tabindex="0" title="Нажми, чтобы перевернуть"><div class="ai-fc-inner"><div class="ai-fc-face ai-fc-q"><span class="ai-fc-tag">Вопрос</span><span class="ai-fc-txt">' + c37.q + '</span><span class="ai-fc-hint">👇 нажми — ответ</span></div><div class="ai-fc-face ai-fc-a"><span class="ai-fc-tag">Ответ</span><span class="ai-fc-txt">' + c37.a + '</span><span class="ai-fc-hint">👇 нажми — вопрос</span></div></div></div>';
              });
              fc37 += '</div>';
              out.push(fc37);
            }
            continue;
          }
          const callout = trimmed.match(/^(💡|⚠️|✅|❗)\s*(.*)$/);
          if (callout) {
            const cls = callout[1] === '💡' ? 'tip' : (callout[1] === '✅' ? 'rule' : 'warn');
            let body = callout[2];
            const bullet = [];
            while (i + 1 < lines.length && /^-\s/.test(lines[i + 1].trim())) {
              i++;
              bullet.push(lines[i].trim().replace(/^-\s*/, ''));
            }
            if (bullet.length) body += bullet.map(function (b) { return '<div class="ai-li">• ' + b + '</div>'; }).join('');
            out.push('<div class="ai-callout ' + cls + '"><span class="ai-callout-ico">' + callout[1] + '</span><span>' + body + '</span></div>');
            i++;
            continue;
          }
          if (/^Шаг\s*\d+[:.]?\s*/.test(trimmed)) {
            const steps = [];
            while (i < lines.length && /^Шаг\s*\d+[:.]?\s*/.test(lines[i].trim())) {
              const sm = lines[i].trim().match(/^(Шаг\s*\d+)[:.]?\s*(.*)$/);
              steps.push({ n: sm[1], v: sm[2] });
              i++;
            }
            let s = '<div class="ai-steps">';
            steps.forEach(function (st) {
              s += '<div class="ai-step"><span class="ai-step-num">' + st.n + '</span><div class="ai-step-body">' + st.v + '</div></div>';
            });
            s += '</div>';
            out.push(s);
            continue;
          }
          const versus = trimmed.match(/^(.{1,120}?)\s+⇄\s+(.{1,120})$/);
          if (versus) {
            out.push('<div class="ai-versus"><div class="ai-versus-col">' + versus[1] + '</div><div class="ai-versus-col">' + versus[2] + '</div></div>');
            i++;
            continue;
          }
          if (/^\u0000FILE\d+\u0001$/.test(trimmed)) { out.push(trimmed); i++; continue; }
          if (/^\u0000CODE\d+\u0001$/.test(trimmed)) { out.push(trimmed); i++; continue; }
          if (trimmed === '') { i++; continue; }
          out.push(trimmed);
          i++;
        }
        html = out.join('<br>');
        html = html.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
        html = html.replace(/!\[[^\]]*\]\((https:[^)\s]+)\)/g, '<img class="ai-agent-img" src="$1" alt="Картинка агента" loading="lazy" referrerpolicy="no-referrer">');
        html = html.replace(/`([^`\n]+)`/g, '<code class="ai-inline-code">$1</code>');
        html = html.replace(/^- (.+)$/gm, '<div class="ai-li">• $1</div>');
        html = aiHl37(html);
        html = html.replace(/\u0000CODE(\d+)\u0001/g, function (_, idx) {
          const code = aiCodeStore37[Number(idx)] || '';
          return '<div class="ai-code-wrap"><button class="ai-copy-code" data-ai-code="' + idx + '">📋 Копировать</button><pre><code>' + pyHighlight37(code) + '</code></pre></div>';
        });
        html = html.replace(/\u0000FILE(\d+)\u0001/g, function (_, idx) {
          const f = aiFileStore37[Number(idx)] || { name: 'файл.txt', content: '' };
          const kb = (f.content.length / 1024).toFixed(1);
          return '<div class="ai-file-card"><span class="ai-file-ico">📄</span><span class="ai-file-name">' + esc(f.name) + '<small>' + kb + ' КБ · ' + esc(String(f.name).split('.').pop().toUpperCase()) + '</small></span><button class="ai-file-btn" data-ai-file="' + idx + '">📥 Скачать файл</button></div>';
        });
        return html;
      } catch (eMd37) { return esc(raw); }
    }

    let aiKatexReady37 = false, aiKatexLoading37 = false;
    function aiKatexEnsure37(cb37) {
      try {
        if (aiKatexReady37 && window.renderMathInElement) { cb37(); return; }
        if (aiKatexLoading37) { const iv37 = setInterval(function () { if (aiKatexReady37 && window.renderMathInElement) { clearInterval(iv37); cb37(); } }, 200); setTimeout(function () { clearInterval(iv37); }, 15000); return; }
        aiKatexLoading37 = true;
        const css37 = document.createElement('link');
        css37.rel = 'stylesheet';
        css37.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
        document.head.appendChild(css37);
        const s137 = document.createElement('script');
        s137.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
        s137.onload = function () {
          const s237 = document.createElement('script');
          s237.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js';
          s237.onload = function () { aiKatexReady37 = true; aiKatexLoading37 = false; cb37(); };
          s237.onerror = function () { aiKatexLoading37 = false; };
          document.head.appendChild(s237);
        };
        s137.onerror = function () { aiKatexLoading37 = false; };
        document.head.appendChild(s137);
      } catch (eK37) { aiKatexLoading37 = false; }
    }
    function aiKatexTypeset37(root37) {
      try {
        if (!root37) return;
        const txt37 = String(root37.textContent || '');
        if (txt37.indexOf('$') === -1 && txt37.indexOf('\\(') === -1 && txt37.indexOf('\\[') === -1) return;
        if (!window.renderMathInElement || !aiKatexReady37) { aiKatexEnsure37(function () { try { aiKatexTypeset37(root37); } catch (eK337) {} }); return; }
        window.renderMathInElement(root37, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '\\(', right: '\\)', display: false },
            { left: '$', right: '$', display: false }
          ],
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
          ignoredClasses: ['katex', 'ai-code-wrap'],
          throwOnError: false
        });
      } catch (eK237) {}
    }

    (function aiInjectStyles37() {
      try {
        if (document.getElementById('ai-engine-styles37')) return;
        const st = document.createElement('style');
        st.id = 'ai-engine-styles37';
        st.textContent = ''
          + '.ai-table-wrap { margin: 10px 0; overflow-x: auto; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }'
          + '.ai-table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }'
          + '.ai-table th, .ai-table td { padding: 8px 11px; border-bottom: 1px solid var(--border); text-align: left; word-break: break-word; }'
          + '.ai-table th { background: rgba(16,185,129,.10); font-weight: 800; white-space: nowrap; }'
          + '.ai-table tr:last-child td { border-bottom: none; }'
          + '.ai-csv-btn, .ai-file-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-weight: 700; font-size: 0.68rem; padding: 6px 11px; border-radius: 999px; cursor: pointer; transition: border-color .15s, transform .15s; }'
          + '.ai-csv-btn:hover, .ai-file-btn:hover { border-color: #059669; transform: translateY(-1px); }'
          + '.ai-callout { display: flex; gap: 9px; align-items: flex-start; margin: 9px 0; padding: 10px 13px; border-radius: 14px; font-size: 0.82rem; line-height: 1.5; border: 1px solid; }'
          + '.ai-callout.tip { background: color-mix(in srgb, #f59e0b 10%, var(--card)); border-color: #f59e0b; }'
          + '.ai-callout.warn { background: color-mix(in srgb, #ef4444 9%, var(--card)); border-color: #ef4444; }'
          + '.ai-callout.rule { background: color-mix(in srgb, #10b981 9%, var(--card)); border-color: #10b981; }'
          + '.ai-callout-ico { flex-shrink: 0; font-size: 1rem; }'
          + 'mark.ai-hl { background: rgba(250,204,21,.35); color: inherit; border-radius: 4px; padding: 0 3px; font-weight: 700; }'
          + '.ai-steps { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }'
          + '.ai-step { display: flex; gap: 10px; align-items: flex-start; background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 9px 12px; }'
          + '.ai-step-num { flex-shrink: 0; font-weight: 800; font-size: 0.66rem; color: #fff; background: linear-gradient(135deg,#059669,#10b981); border-radius: 999px; padding: 3px 10px; margin-top: 1px; white-space: nowrap; }'
          + '.ai-step-body { font-size: 0.82rem; line-height: 1.5; }'
          + '.ai-versus { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; }'
          + '.ai-versus-col { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 10px 12px; font-size: 0.8rem; line-height: 1.45; }'
          + '.ai-versus-col:first-child { border-left: 3px solid #6366f1; }'
          + '.ai-versus-col:last-child { border-left: 3px solid #f59e0b; }'
          + 'details.ai-spoiler { margin: 9px 0; border: 1px dashed var(--border); border-radius: 14px; background: var(--card); overflow: hidden; }'
          + 'details.ai-spoiler summary { cursor: pointer; font-weight: 700; font-size: 0.8rem; padding: 9px 13px; user-select: none; list-style: none; }'
          + 'details.ai-spoiler summary::-webkit-details-marker { display: none; }'
          + 'details.ai-spoiler[open] summary { border-bottom: 1px solid var(--border); }'
          + '.ai-spoiler-body { padding: 10px 13px; font-size: 0.82rem; line-height: 1.55; }'
          + '.ai-fcards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 9px; margin: 10px 0; }'
          + '.ai-fcard { perspective: 900px; min-height: 128px; cursor: pointer; outline: none; }'
          + '.ai-fcard .ai-fc-inner { position: relative; width: 100%; height: 100%; min-height: 128px; transform-style: preserve-3d; transition: transform .45s cubic-bezier(.4,0,.2,1); }'
          + '.ai-fcard.flip .ai-fc-inner { transform: rotateY(180deg); }'
          + '.ai-fc-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; display: flex; flex-direction: column; gap: 5px; justify-content: center; align-items: center; text-align: center; padding: 10px 12px; border-radius: 16px; font-size: 0.8rem; line-height: 1.45; border: 1px solid var(--border); background: var(--card); word-break: break-word; }'
          + '.ai-fc-face.ai-fc-a { transform: rotateY(180deg); background: linear-gradient(150deg, rgba(16,185,129,.14), rgba(99,102,241,.12)), var(--card); border-color: rgba(16,185,129,.55); }'
          + '.ai-fc-tag { font-size: 0.6rem; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: #059669; background: rgba(16,185,129,.12); border-radius: 999px; padding: 2px 9px; }'
          + '.ai-fc-a .ai-fc-tag { color: #6366f1; background: rgba(99,102,241,.12); }'
          + '.ai-fc-txt { font-weight: 700; }'
          + '.ai-fc-hint { font-size: 0.62rem; opacity: 0.6; margin-top: auto; }'
          + '.ai-att-file { background: var(--card); border: 1px solid var(--border); }'
          + '.ai-att-fico { font-size: 1rem; }'
          + '.ai-att-fname { display: flex; flex-direction: column; max-width: 150px; font-size: 0.68rem; font-weight: 700; line-height: 1.25; }'
          + '.ai-att-fname small { font-weight: 600; opacity: 0.65; }'
          + '.ai-msg-files { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }'
          + '.ai-msg-file { display: inline-flex; align-items: center; gap: 4px; background: rgba(99,102,241,.12); border: 1px solid rgba(99,102,241,.35); border-radius: 999px; padding: 3px 10px; font-size: 0.68rem; font-weight: 700; }'
          + '.ai-msg-file small { opacity: 0.65; }'
          + '.ai-file-card { display: flex; align-items: center; gap: 10px; margin: 10px 0; padding: 11px 13px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }'
          + '.ai-file-ico { font-size: 1.3rem; flex-shrink: 0; }'
          + '.ai-file-name { flex: 1; min-width: 0; font-weight: 700; font-size: 0.8rem; display: flex; flex-direction: column; gap: 1px; }'
          + '.ai-file-name small { font-weight: 600; opacity: .6; font-size: 0.66rem; }'
          + '.ai-msg .ai-body > br:first-child { display: none; }';
        document.head.appendChild(st);
      } catch (eCss37) {}
    })();

    /* ============ ЧАСТЬ 2: ПРЕМИУМ-ОБОЛОЧКА ИИ-НАСТАВНИКА 37 (v3.7 Neural Engine) ============ */
    const aiCodeStore37 = [];
    let aiRenderLock37 = false;
    let aiUserScrolled37 = false;
    let aiStopGen37 = false;
    let aiActiveAbort37 = null; /* активный сетевой запрос — чтобы кнопка «стоп» могла его оборвать */

    function pyHighlight37(code) {
      try {
        let s = esc(code);
        const stash = [];
        s = s.replace(/#[^\n<]*/g, function (m) { stash.push(m); return '\uE000' + String.fromCharCode(0xE100 + stash.length - 1) + '\uE000'; });
        s = s.replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, function (m) { stash.push(m); return '\uE000' + String.fromCharCode(0xE100 + stash.length - 1) + '\uE000'; });
        s = s.replace(/\b(def|class|if|elif|else|for|while|return|import|from|in|not|and|or|True|False|None|print|range|len|int|str|float|input|break|continue|try|except|lambda|with|as|pass)\b/g, '<span class="tk-kw">$1</span>');
        s = s.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tk-num">$1</span>');
        s = s.replace(/\uE000(.)\uE000/g, function (_, ch) {
          const i = ch.charCodeAt(0) - 0xE100;
          const cls = /^#/.test(stash[i] || '') ? 'tk-com' : 'tk-str';
          return '<span class="' + cls + '">' + stash[i] + '</span>';
        });
        return s;
      } catch (ePh37) { return esc(code); }
    }

    function aiMsgMeta37(m) {
      try {
        let badge = '';
        if (m.who === 'bot') {
          badge = m.mode === 'web' ? '<span class="ai-mode-badge web">🌐 Веб-ридер</span>'
            : (m.mode === 'solve' ? '<span class="ai-mode-badge solve">🧮 Решатель</span>'
              : '<span class="ai-mode-badge">💬 Диалог</span>');
        }
        return '<div class="ai-meta">' + badge + (m.comp ? '<span class="ai-mode-badge comp" title="Старое сообщение сжато для экономии памяти">✂️ выжимка</span>' : '') + '<span class="ai-time">' + localClock(m.ts) + '</span></div>';
      } catch (eMm37) { return ''; }
    }

    function aiSources37(m) {
      try {
        if (!m || m.who !== 'bot' || !m.t) return '';
        let imgSet37 = [];
        try {
          imgSet37 = (String(m.t).match(/!\[[^\]]*\]\((https:[^)\s]+)\)/g) || []).map(function (s37) {
            return s37.replace(/^!\[[^\]]*\]\(/, '').replace(/\)$/, '');
          });
        } catch (eIg37) { imgSet37 = []; }
        const urls = (String(m.t).match(/https?:\/\/[^\s)"'<>]+/g) || []).filter(function (u37) {
          if (imgSet37.indexOf(u37) !== -1) return false;
          try { const h37 = new URL(u37).hostname.replace(/^www\./, ''); if (/(^|\.)pollinations\.ai$/.test(h37)) return false; } catch (eH37) {}
          return true;
        });
        if (!urls || !urls.length) return '';
        const chips = urls.slice(0, 3).map(function (u) {
          let host = u;
          try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (eH37) {}
          return '<span class="ai-src-chip" title="' + esc(u) + '">🔗 ' + esc(host) + '</span>';
        }).join('');
        return '<div class="ai-src-chips">' + chips + '</div>';
      } catch (eSrc37) { return ''; }
    }

    function aiActions37(m, isLast) {
      try {
        if (!m || m.who !== 'bot' || !m.t) return '';
        let html = '<div class="ai-acts">';
        html += '<button class="ai-act-btn" data-ai-copy="' + String(m.ts) + '" title="Скопировать ответ">📋</button>';
        html += '<button class="ai-act-btn" data-ai-speak="' + String(m.ts) + '" title="Озвучить ответ">🔊</button>';
        const seqM37 = String(m.t).match(/⟦SEQFILE:([^⟧]*)⟧/);
        if (seqM37) html += '<button class="ai-act-btn" data-ai-seqfile="' + esc(seqM37[1]) + '" title="Скачать полный список чисел">📥 Скачать полный список (.txt)</button>';
        const hasCode37 = /```[\s\S]*?```/.test(String(m.t));
        if (hasCode37) {
          html += '<button class="ai-act-btn" data-ai-sandbox="' + String(m.ts) + '" title="Открыть код в Код-песочнице">▶ В песочницу</button>';
          html += '<button class="ai-act-btn" data-ai-doctor="' + String(m.ts) + '" title="Проверить код на ошибки">🩺 Код-доктор</button>';
        }
        html += '</div>';
        return html;
      } catch (eAc37) { return ''; }
    }

    function aiNav37(text) {
      try {
        const t = String(text || '').toLowerCase();
        if (/барахолк|лицей-маркет|лимаркет|продам|куплю|объявлен/.test(t)) return '[[tab:market|🛍️ Перейти в Лицей-Маркет]]\n';
        if (/звонк|расписан/.test(t)) return '[[tab:home|⏰ Открыть расписание звонков]]\n';
        if (/питом|талисман|мой класс/.test(t)) return '[[tab:class|🐾 Мой класс]]\n';
        if (/викторин|игр/.test(t)) return '[[tab:games|🎮 Игровая Лицея 37]]\n';
        return '';
      } catch (eNv37) { return ''; }
    }

    function aiMode37(text) {
      const t = String(text || '');
      if (/https?:\/\//.test(t)) return 'web';
      if (/реши|уравнен|вычисл|задач|пример|сколько будет/i.test(t)) return 'solve';
      return 'dialog';
    }

    function aiAutoScroll37() {
      try {
        const wrap = document.getElementById('ai-msgs');
        if (!wrap || aiUserScrolled37) return;
        wrap.scrollTop = wrap.scrollHeight;
      } catch (eAs37) {}
    }

    function renderAiMsgsPolish37() {
      const wrap = document.getElementById('ai-msgs');
      if (!wrap || aiRenderLock37) return;
      if (!aiChat.length) {
        const u = getCurrentUser();
        wrap.innerHTML = '<div class="ai-welcome"><div class="aw-logo">🤖</div><h3>ИИ-Наставник 37</h3><p>Привет' + (u ? ', ' + esc(u.name) : '') + '! Я помогу с учёбой, расскажу о Лицее №37, найду информацию в интернете и сгенерирую викторину. Напиши вопрос — отвечу 👋</p></div>';
        return;
      }
      let lastUserIdx = -1, lastBotIdx = -1;
      for (let i = aiChat.length - 1; i >= 0; i--) {
        if (lastUserIdx === -1 && aiChat[i].who === 'user') lastUserIdx = i;
        if (lastBotIdx === -1 && aiChat[i].who === 'bot') lastBotIdx = i;
        if (lastUserIdx !== -1 && lastBotIdx !== -1) break;
      }
      let lastTs = 0;
      wrap.innerHTML = aiChat.map(function (m, i) {
        let html = '';
        if (m.ts - lastTs > 30 * 60 * 1000) html += '<div class="ai-msg-sep">' + localClock(m.ts) + '</div>';
        lastTs = m.ts;
        if (m.who === 'sys') {
          html += '<div class="ai-msg sys">' + aiMdRender37(m.t) + '</div>';
        } else if (m.who === 'user') {
          html += '<div class="ai-msg user">' + esc(m.t) +
            ((m.photos && m.photos.length) ? '<div class="ai-msg-photos">' + m.photos.map(function (p37) { return '<img class="ai-msg-photo" src="' + p37 + '" alt="фото">'; }).join('') + '</div>' : '') +
            ((m.files && m.files.length) ? '<div class="ai-msg-files">' + m.files.map(function (f37) { return '<span class="ai-msg-file">📄 ' + esc(f37.name) + (f37.kb ? ' <small>' + esc(f37.kb) + '</small>' : '') + '</span>'; }).join('') + '</div>' : '') +
            ((m.audio) ? '<div class="ai-msg-audio"><audio controls preload="metadata" src="' + m.audio + '"></audio></div>' : '') +
            '</div>';
        } else {
          html += '<div class="ai-msg bot">' + aiMsgMeta37(m) + '<div class="ai-body">' + aiMdRender37(m.t) + '</div>' + aiSources37(m) + aiActions37(m, i === lastBotIdx) + '</div>';
        }
        return html;
      }).join('');
      try { aiKatexTypeset37(wrap); } catch (eKt37) {}
      aiAutoScroll37();
    }
    const renderAiMsgsBase37 = renderAiMsgs;
    renderAiMsgs = renderAiMsgsPolish37;
    window.renderAiMsgs = renderAiMsgs;

    function aiType37(msg) {
      return new Promise(function (resolve) {
        const wrap = document.getElementById('ai-msgs');
        if (!wrap) { resolve(); return; }
        aiRenderLock37 = true;
        const bubble = document.createElement('div');
        bubble.className = 'ai-msg bot';
        bubble.innerHTML = aiMsgMeta37(msg) + '<div class="ai-body"><span class="ai-type-target"></span><span class="ai-cursor">▍</span></div>';
        wrap.appendChild(bubble);
        /* стоп-кнопка больше не нужна: кнопку отправки ➤ можно нажать ещё раз — она остановит генерацию */
        const target = bubble.querySelector('.ai-type-target');
        const full = String(msg.t || '');
        let pos = 0;
        try {
          if (typeof bubble.scrollIntoView === 'function') bubble.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (eSv37) { try { bubble.scrollIntoView(); } catch (eSv237) {} }
        const iv = setInterval(function () {
          try {
            if (aiStopGen37) pos = full.length;
            pos = Math.min(full.length, pos + 20);
            if (target) target.innerHTML = aiMdRender37(full.slice(0, pos));
            if (pos >= full.length) {
              clearInterval(iv);
              try { stopBtn.remove(); } catch (eSr37) {}
              bubble.innerHTML = aiMsgMeta37(msg) + '<div class="ai-body">' + aiMdRender37(msg.t) + '</div>' + aiSources37(msg) + aiActions37(msg, true);
              try { aiKatexTypeset37(bubble.querySelector('.ai-body')); } catch (eKt37) {}
              aiRenderLock37 = false;
              renderAiMsgs();
              resolve();
            }
          } catch (eTw37) {
            clearInterval(iv);
            aiRenderLock37 = false;
            try { renderAiMsgs(); } catch (e37) {}
            resolve();
          }
        }, 20);
      });
    }

    let thoughtsEl37 = null, aiThoughtTimers37 = [], aiThoughtStopwatch37 = null, aiThoughtStart37 = 0;
    let aiThoughtQuery37 = '';
    function aiAddStep37(text) {
      try {
        if (!thoughtsEl37) return;
        const body = thoughtsEl37.querySelector('.ai-th-steps');
        if (!body) return;
        const step = document.createElement('div');
        step.className = 'th-step';
        step.textContent = text;
        body.appendChild(step);
      } catch (eSt37) {}
    }
    function startThoughts37() {
      try {
        const wrap = document.getElementById('ai-msgs');
        if (!wrap) return;
        const el = document.createElement('div');
        el.className = 'ai-thoughts open';
        el.innerHTML = '<button class="ai-thoughts-head"><span class="ai-neuro-dot"></span>🧠 Ход мыслей ИИ-Наставника<span class="ai-thoughts-time">Думаю... 0.0 сек</span></button><div class="ai-thoughts-body"><div class="ai-th-steps"></div><div class="ai-progress"><div class="ai-progress-fill" style="width:4%"></div></div></div>';
        wrap.appendChild(el);
        thoughtsEl37 = el;
        aiAutoScroll37();
        aiThoughtStart37 = Date.now();
        const q37 = String(aiThoughtQuery37 || '').replace(/\s+/g, ' ').trim();
        if (q37) aiAddStep37('👤 Пользователь спрашивает: «' + (q37.length > 90 ? q37.slice(0, 90) + '…' : q37) + '»');
        aiAddStep37('🧭 Понимаю, что именно нужно узнать...');
        aiThoughtTimers37.push(setTimeout(function () { aiAddStep37('📚 Сверяюсь с базой знаний Лицея №37...'); }, 1400));
        aiThoughtTimers37.push(setTimeout(function () { aiAddStep37('🌐 Ищу дополнительные факты в интернете...'); }, 3200));
        aiThoughtTimers37.push(setTimeout(function () { aiAddStep37('✍️ Формулирую ответ словами...'); }, 5600));
        aiThoughtStopwatch37 = setInterval(function () {
          try {
            const t = (Date.now() - aiThoughtStart37) / 1000;
            const tl = el.querySelector('.ai-thoughts-time');
            const fill = el.querySelector('.ai-progress-fill');
            if (tl) tl.textContent = 'Думаю... ' + t.toFixed(1) + ' сек';
            if (fill) fill.style.width = Math.min(96, 4 + t * 22) + '%';
          } catch (eSw37) {}
        }, 100);
      } catch (eTs37) {}
    }
    function finishThoughts37(silent) {
      try {
        aiThoughtTimers37.forEach(function (t) { clearTimeout(t); });
        aiThoughtTimers37 = [];
        if (aiThoughtStopwatch37) { clearInterval(aiThoughtStopwatch37); aiThoughtStopwatch37 = null; }
        const el = thoughtsEl37;
        thoughtsEl37 = null;
        if (!el) return;
        const t = ((Date.now() - aiThoughtStart37) / 1000).toFixed(1);
        const tl = el.querySelector('.ai-thoughts-time');
        const fill = el.querySelector('.ai-progress-fill');
        if (tl) tl.textContent = 'Рассуждал ' + t + ' сек';
        if (fill) fill.style.width = '100%';
        if (!silent) setTimeout(function () { try { el.classList.remove('open'); } catch (e37) {} }, 1200);
      } catch (eFt37) {}
    }

    function setAiHeadStatus37(text, busy) {
      try {
        const el = document.getElementById('ai-head-status');
        if (el) el.textContent = text;
        const sb = document.getElementById('ai-send');
        if (sb) {
          sb.classList.toggle('busy', !!busy);
          sb.innerHTML = busy ? '⏹' : '➤';
          sb.title = busy ? 'Остановить генерацию' : 'Отправить';
        }
      } catch (eSh37) {}
    }
    function completionFeedback37() {
      try {
        if (typeof isDndActive37 === 'function' && !isDndActive37()) toast('✅ ИИ-Наставник закончил ответ.', 'success');
      } catch (eCf37) {}
    }
    function autoGrowAiInput37() {
      try {
        const inp = document.getElementById('ai-input');
        if (!inp) return;
        inp.style.height = 'auto';
        inp.style.height = Math.min(110, inp.scrollHeight) + 'px';
      } catch (eAg37) {}
    }
    function updateAiClearBtn37() { /* кнопка очистки поля убрана по запросу */ }
    function persistAiState37() {
      try {
        const inp = document.getElementById('ai-input');
        const wrap = document.getElementById('ai-msgs');
        const st = polishLsGet('ai_state', {});
        if (inp) st.draft = inp.value;
        if (wrap) st.scroll = wrap.scrollTop;
        polishLsSet('ai_state', st);
      } catch (ePs37) {}
    }
    function restoreAiState37() {
      try {
        const st = polishLsGet('ai_state', {});
        const inp = document.getElementById('ai-input');
        const wrap = document.getElementById('ai-msgs');
        if (inp && st.draft) inp.value = st.draft;
        updateAiClearBtn37();
        autoGrowAiInput37();
        if (wrap && typeof st.scroll === 'number') setTimeout(function () { try { wrap.scrollTop = st.scroll; } catch (e37) {} }, 0);
      } catch (eRs37) {}
    }

    /* фото/скриншот: распознанный текст уходит ИИ скрыто, пользователь видит только короткую метку */
    let aiHiddenCtx37 = '';
    const AI_PHOTO_MARKER37 = '📷 Фото / скриншот';
    function aiQText37(text) {
      try {
        if (String(text).trim() === AI_PHOTO_MARKER37 && aiHiddenCtx37) return String(text) + '\n\n' + aiHiddenCtx37;
      } catch (eQ37) {}
      return text;
    }
    /* ============================================================
       🌐 L37 AI WEB READER v1 — наставник умеет читать интернет и свой код.
       • Вставь ссылку в сообщение — наставник скачает страницу (наш сайт —
         напрямую, чужие сайты через бесплатный сервис-читалку r.jina.ai,
         потому что браузеру запрещён прямой доступ к чужим сайтам — CORS)
         и ответит по её содержимому.
       • Фразы «как сделан сайт», «покажи код», упоминание файла
         (index.html, ai-engine.js…) — наставник заглянет в код портала:
         файл большой, поэтому умный поиск находит куски по словам вопроса.
       Контекст подмешивается в промпт через aiWebPrompt37() (точка в
       aiBridgeSystemPrompt37), сбор — в aiGatherWebCtx37 перед ответом.
       Ни один существующий движок не изменён и не удалён.
       ============================================================ */
    let aiWebCtx37 = '';
    let aiWebCtxNote37 = '';

    function aiExtractUrl37(t) {
      try {
        const m = String(t || '').match(/https?:\/\/[^\s<>"')\]]+/i);
        return m ? m[0].replace(/[.,;:!]+$/, '') : '';
      } catch (eUr37) { return ''; }
    }

    function aiSiteFilePick37(t) {
      try {
        const s = String(t || '').toLowerCase();
        const files37 = ['index.html', 'ai-engine.js', 'sw.js', 'tasks.html', 'admin.html', 'sandbox.html', 'manifest.json', 'package.json', 'push-config.json'];
        for (let i = 0; i < files37.length; i++) { if (s.indexOf(files37[i]) !== -1) return files37[i]; }
        if (/(код|исходник|исходн|как сделан|как устроен|как работает|что внутри|из чего состоит)/i.test(s)) {
          if (/(чат|наставник|нейро|голос|микрофон|аудио|распозн)/i.test(s)) return 'ai-engine.js';
          if (/(звонок|звонки|расписан|урок|главн|сайт)/i.test(s)) return 'index.html';
          if (/(уведомлен|пуш)/i.test(s)) return 'sw.js';
          if (/(задач|задани|домашк|таск)/i.test(s)) return 'tasks.html';
          if (/(админ|администр)/i.test(s)) return 'admin.html';
          return 'index.html';
        }
        return '';
      } catch (eFi37) { return ''; }
    }

    async function aiFetchUrlText37(url) {
      try {
        const isSelf37 = url.indexOf(location.origin) === 0 || /licey37-nk\.github\.io/i.test(url);
        const attempts37 = isSelf37 ? [url] : ['https://r.jina.ai/' + url, url];
        for (let i = 0; i < attempts37.length; i++) {
          try {
            const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
            const tmr = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (eAb37) {} }, 20000) : null;
            const r = await fetch(attempts37[i], { signal: ctrl ? ctrl.signal : undefined });
            if (tmr) clearTimeout(tmr);
            if (!r.ok) continue;
            const txt = await r.text();
            if (txt && txt.length > 200) return txt;
          } catch (eF37) {}
        }
      } catch (eFu37) {}
      return '';
    }

    function aiCleanPageText37(t) {
      try {
        let s = String(t || '');
        s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
        s = s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        return s.replace(/\s+/g, ' ').trim();
      } catch (eCl37) { return String(t || ''); }
    }

    function aiPickFragments37(src, question, fragSize, maxFrags) {
      try {
        const words37 = String(question || '').toLowerCase().match(/[a-zа-яё0-9_]{4,}/gi) || [];
        const stop37 = ['какой','какая','какие','этот','это','тут','там','почему','скажи','покажи','расскажи','объясни','пожалуйста','спасибо','есть','тоже','чтобы','когда','где','можешь','нужно','надо','сделай','сделан','который','только','очень','больше'];
        const qs37 = words37.filter(function (w) { return stop37.indexOf(w) === -1; }).slice(0, 12);
        const lower37 = String(src || '').toLowerCase();
        const picked37 = [];
        const used37 = [];
        for (let w = 0; w < qs37.length && picked37.length < maxFrags; w++) {
          let idx = 0;
          while (picked37.length < maxFrags) {
            idx = lower37.indexOf(qs37[w], idx);
            if (idx === -1) break;
            let ok = true;
            for (let u = 0; u < used37.length; u++) { if (Math.abs(used37[u] - idx) < fragSize) { ok = false; break; } }
            if (ok) {
              const start37 = Math.max(0, idx - Math.floor(fragSize / 2));
              picked37.push('…' + String(src).slice(start37, start37 + fragSize) + '…');
              used37.push(idx);
            }
            idx += qs37[w].length;
          }
        }
        if (!picked37.length) return ['…' + String(src || '').slice(0, fragSize * 2) + '…'];
        return picked37;
      } catch (ePf37) { return ['…' + String(src || '').slice(0, fragSize) + '…']; }
    }

    async function aiGatherWebCtx37(q) {
      aiWebCtx37 = '';
      aiWebCtxNote37 = '';
      try {
        const url37 = aiExtractUrl37(q);
        const file37 = url37 ? '' : aiSiteFilePick37(q);
        if (url37) {
          try { aiAddStep37('🌐 Читаю страницу по ссылке...'); } catch (eSt37) {}
          let src37 = await aiFetchUrlText37(url37);
          if (!src37) return;
          if (/<html|<body|<!doctype/i.test(src37.slice(0, 2000))) src37 = aiCleanPageText37(src37);
          const frags37 = aiPickFragments37(src37, q, 2600, 3);
          aiWebCtx37 = ('Ссылка ученика: ' + url37 + '\n' + frags37.join('\n---\n')).slice(0, 9000);
          aiWebCtxNote37 = 'страница ' + url37;
        } else if (file37) {
          try { aiAddStep37('📂 Смотрю код сайта...'); } catch (eSt237) {}
          const fileUrl37 = new URL(file37, location.href).toString();
          const src37 = await aiFetchUrlText37(fileUrl37);
          if (!src37) return;
          const frags37 = aiPickFragments37(src37, q, 2400, 3);
          aiWebCtx37 = ('Код файла ' + file37 + ' портала (нашёл места по вопросу):\n' + frags37.join('\n---\n')).slice(0, 9000);
          aiWebCtxNote37 = 'код ' + file37;
        }
      } catch (eGw37) { aiWebCtx37 = ''; aiWebCtxNote37 = ''; }
    }

    function aiWebPrompt37() {
      try {
        if (!aiWebCtx37) return '';
        return '\n\nWEB-КОНТЕКСТ (' + aiWebCtxNote37 + ') — свежепрочитанный материал. Если он относится к вопросу — отвечай, опираясь на него, и не выдумывай того, чего в нём нет:\n' + aiWebCtx37;
      } catch (eWp37) { return ''; }
    }

    async function aiSendPolish37() {
      const inp = document.getElementById('ai-input');
      if (!inp) return;
      const rawText37 = inp.value.trim();
      const photos37 = aiPendingPhotos37.slice();
      const files37 = aiPendingFiles37.slice();
      if ((!rawText37 && !photos37.length && !files37.length) || aiBusy) return;
      const attParts37 = [];
      if (photos37.length) attParts37.push('📷 Фото' + (photos37.length > 1 ? ' (' + photos37.length + ')' : ''));
      if (files37.length) attParts37.push('📎 ' + (files37.length > 1 ? 'Файлы (' + files37.length + ')' : 'Файл') + ': ' + files37.map(function (f37) { return f37.name; }).join(', '));
      const text = rawText37 || attParts37.join(' + ') || '📷 Фото отправлено';
      inp.value = '';
      aiPendingPhotos37 = [];
      aiPendingFiles37 = [];
      aiAttachRender37();
      autoGrowAiInput37();
      updateAiClearBtn37();
      try {
        const st = polishLsGet('ai_state', {});
        st.draft = '';
        polishLsSet('ai_state', st);
      } catch (eDr37) {}
      aiUserScrolled37 = false;
      aiGreeted = true;
      aiThoughtQuery37 = text;
      aiChat.push({ who: 'user', t: text, ts: Date.now(), photos: photos37, files: files37.map(function (f37) { return { name: f37.name, kb: f37.kb }; }) });
      try { aiStatBump37(); } catch (eSt37) {}
      aiEnforceMemory37();
      try { aiRememberUser(text); } catch (eRm37) {}
      aiBusy = true;
      aiStopGen37 = false;
      try {
        try { setAiHeadStatus37('🧠 Думаю...', true); } catch (eHd37) {}
        try { renderAiMsgs(); } catch (eRn37) {}
        try { startThoughts37(); } catch (eTh37) {}
        let answer;
        try {
          let qText37 = rawText37;
          if (files37.length) {
            const fParts37 = [];
            for (let i37 = 0; i37 < files37.length; i37++) {
              const body37 = files37[i37].text.length > 60000 ? files37[i37].text.slice(0, 60000) + '\n…(файл длинный, дальше обрезано)' : files37[i37].text;
              fParts37.push('— Файл «' + files37[i37].name + '» (' + files37[i37].kb + '):\n' + body37);
            }
            qText37 = (qText37 ? qText37 + '\n\n' : '') + '[Пользователь прикрепил файлы. Содержимое:\n' + fParts37.join('\n\n') + '\n] Используй эти данные, чтобы помочь.';
          }
          if (photos37.length) {
            try {
              const ocrParts37 = [];
              for (let i37 = 0; i37 < Math.min(3, photos37.length); i37++) {
                const okT37 = await aiEnsureTesseract37();
                if (!okT37) break;
                const resT37 = await window.Tesseract.recognize(photos37[i37], 'rus+eng');
                const txT37 = String(resT37 && resT37.data && resT37.data.text || '').replace(/\s+/g, ' ').trim();
                if (txT37) ocrParts37.push('Фото ' + (i37 + 1) + ': ' + (txT37.length > 2500 ? txT37.slice(0, 2500) + '…' : txT37));
              }
              qText37 = (rawText37 ? rawText37 + '\n\n' : '') +
                '[Пользователь прикрепил ' + photos37.length + ' фото.' +
                (ocrParts37.length ? ' Распознанный текст с фото:\n' + ocrParts37.join('\n') : ' Текст распознать не удалось.') +
                ' Объясни, что здесь, и помоги как наставник.]';
            } catch (eO37) { qText37 = rawText37; }
          }
          try { await aiGatherWebCtx37(qText37 || text); } catch (eW37) { aiWebCtx37 = ''; aiWebCtxNote37 = ''; }
          answer = await aiAnswer(qText37 || text);
        }
        catch (eAn37) { answer = aiStopGen37 ? '⏹ Остановлено. Спроси ещё — я на связи!' : 'Ой, что-то пошло не так 🙈 Попробуй спросить ещё раз — я на связи!'; }
        if (!answer) answer = aiPick(AI_DUNNO);
        try { finishThoughts37(); } catch (eFt37) {}
        aiChat = aiChat.filter(function (m) { return m.who !== 'bot' || AI_THINK.indexOf(m.t) === -1; });
        try { setAiHeadStatus37('● Готов помочь', false); } catch (eHd237) {}
        if (aiStopGen37) {
          try { renderAiMsgs(); } catch (eRn237) {}
          try { completionFeedback37(); } catch (eCf37) {}
        } else {
          const nav = aiNav37(text);
          const msg = { who: 'bot', t: nav + answer, ts: Date.now(), mode: aiMode37(text), rating: 0 };
          aiChat.push(msg);
          aiEnforceMemory37();
          await aiType37(msg);
          try { completionFeedback37(); } catch (eCf237) {}
        }
      } catch (eSd37) {
        try { finishThoughts37(true); } catch (eFt37) {}
        try { setAiHeadStatus37('● Готов помочь', false); } catch (eHd337) {}
        try { renderAiMsgs(); } catch (eRn337) {}
      } finally {
        aiBusy = false;
        try { aiSessionSave37(); } catch (eSv37) {}
      }
    }
    const aiSendBase37 = aiSend;
    aiSend = aiSendPolish37;

    const aiToggleBase37 = aiToggle;
    function aiTogglePolish37(force) {
      const win = document.getElementById('ai-window');
      const fab = document.getElementById('ai-fab');
      if (!win || !fab) { try { aiToggleBase37(force); } catch (eTb37) {} return; }
      const open = force !== undefined ? force : win.style.display !== 'flex';
      if (open) {
        win.style.display = 'flex';
        fab.style.display = 'none';
        aiViewportSync37();
        if (!aiGreeted) {
          aiGreeted = true;
          const u = getCurrentUser();
          let hello = aiPick(AI_HI).replace('{name}', aiName());
          if (u && u.role === 'teacher' && u.homeroom) hello += ' Я вижу, вы классный руководитель ' + u.homeroom + ' — здорово!';
          else if (u && u.grade) hello += ' Я вижу, ты из ' + classIdOf(u.grade, u.letter) + ' класса — здорово!';
          hello += ' Я — ИИ-Наставник Лицея №37 🤖 Могу рассказать о школе, Нижнекамске и Татарстане, помочь с Python, физикой и математикой, найти информацию в интернете и сгенерировать викторину. Спроси что-нибудь! 😊';
          aiChat.push({ who: 'bot', t: hello, ts: Date.now(), mode: 'dialog', rating: 0 });
          aiEnforceMemory37();
        }
        restoreAiState37();
        renderAiMsgs();
        setTimeout(function () { try { const i = document.getElementById('ai-input'); if (i) i.focus(); } catch (e37) {} }, 100);
      } else {
        try { if (aiMicRec37) aiMicStop37(false); } catch (eM37) {}
        try { if (aiMicSrOnly37) aiMicSrCancel37(); } catch (eM237) {}
        persistAiState37();
        win.style.display = 'none';
        fab.style.display = 'flex';
        try { win.style.top = ''; win.style.maxHeight = ''; win.style.height = ''; win.style.bottom = ''; } catch (eRst37) {}
      }
    }
    aiToggle = aiTogglePolish37;

    const updateAiStatusBase37 = updateAiStatus;
    function updateAiStatusPolish37() {
      try { updateAiStatusBase37(); } catch (eUs37) {}
      try {
        const el = document.getElementById('ai-db-badge');
        if (el) el.textContent = (aiHfState37 === 'active'
          ? '🤗 База Hugging Face: активна (' + aiHfFiles37 + ' ' + aiHfPlural37(aiHfFiles37) + ')'
          : '📚 База знаний: ' + fmtAiNum37(aiKnowledge.length) + ' тем') + aiHfStatusLine37();
      } catch (eUb37) {}
    }
    updateAiStatus = updateAiStatusPolish37;

    (function initAI37() {
      try {
        const msgs = document.getElementById('ai-msgs');
        if (msgs && !msgs.dataset.aiBound37) {
          msgs.dataset.aiBound37 = '1';
          msgs.addEventListener('scroll', function () {
            try {
              const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 120;
              aiUserScrolled37 = !nearBottom;
              const jb = document.getElementById('ai-jump-end');
              if (jb) jb.style.display = aiUserScrolled37 ? 'flex' : 'none';
            } catch (eSc37) {}
          });
          msgs.addEventListener('click', function (e) {
            try {
              const tcsvBtn = e.target.closest('[data-ai-tcsv]');
              if (tcsvBtn) {
                const tIdx = Number(tcsvBtn.getAttribute('data-ai-tcsv'));
                try { copyTextToClipboard(aiTsvStore37[tIdx] || ''); } catch (eTc37) {}
                tcsvBtn.textContent = '\u2713 Скопировано';
                setTimeout(function () { try { tcsvBtn.textContent = '\U0001f4cb Копировать'; } catch (e37) {} }, 1600);
                return;
              }
              const csvBtn = e.target.closest('[data-ai-csv]');
              if (csvBtn) { aiCsvDownload37(csvBtn.getAttribute('data-ai-csv')); return; }
              const fileBtn = e.target.closest('[data-ai-file]');
              if (fileBtn) { aiFileDownload37(fileBtn.getAttribute('data-ai-file')); return; }
              const codeBtn = e.target.closest('[data-ai-code]');
              if (codeBtn) {
                const idx = Number(codeBtn.getAttribute('data-ai-code'));
                try { copyTextToClipboard(aiCodeStore37[idx] || ''); } catch (eCc37) {}
                codeBtn.textContent = '✓ Скопировано';
                codeBtn.classList.add('ok');
                setTimeout(function () { try { codeBtn.textContent = '📋 Копировать код'; codeBtn.classList.remove('ok'); } catch (e37) {} }, 1600);
                return;
              }
              const copyBtn = e.target.closest('[data-ai-copy]');
              if (copyBtn) {
                const m = aiChat.filter(function (x) { return x.who === 'bot' && String(x.ts) === copyBtn.getAttribute('data-ai-copy'); })[0];
                if (m) { try { copyTextToClipboard(m.t); toast('📋 Ответ скопирован.', 'success'); } catch (e37) {} }
                return;
              }
              const rateBtn = e.target.closest('[data-ai-rate]');
              if (rateBtn) {
                const ts = rateBtn.getAttribute('data-ai-rate-ts');
                const dir = rateBtn.getAttribute('data-ai-rate');
                const m = aiChat.filter(function (x) { return x.who === 'bot' && String(x.ts) === ts; })[0];
                if (m) { m.rating = m.rating === dir ? 0 : dir; renderAiMsgs(); }
                return;
              }
              const speakBtn = e.target.closest('[data-ai-speak]');
              if (speakBtn) { aiSpeakToggle37(speakBtn.getAttribute('data-ai-speak'), speakBtn); return; }
              const seqBtn = e.target.closest('[data-ai-seqfile]');
              if (seqBtn) {
                const pv37 = String(seqBtn.getAttribute('data-ai-seqfile')).split(':');
                aiSeqDownload37(parseInt(pv37[0], 10) || 1, parseInt(pv37[1], 10) || 1);
                return;
              }
              const sandBtn = e.target.closest('[data-ai-sandbox]');
              if (sandBtn) { aiLaunchSandbox37(sandBtn.getAttribute('data-ai-sandbox')); return; }
              const docBtn = e.target.closest('[data-ai-doctor]');
              if (docBtn) { aiCodeDoctor37(docBtn.getAttribute('data-ai-doctor')); return; }
              const quickBtn = e.target.closest('[data-ai-quick]');
              if (quickBtn) {
                const kind = quickBtn.getAttribute('data-ai-quick');
                let lastUser = '';
                for (let i = aiChat.length - 1; i >= 0; i--) { if (aiChat[i].who === 'user') { lastUser = aiChat[i].t; break; } }
                const inp = document.getElementById('ai-input');
                const prefix = kind === 'simple' ? '👶 Объясни проще: ' : (kind === 'cheat' ? '📝 Сделай шпаргалку по теме: ' : '🧠 Проверь меня по теме: ');
                if (inp) inp.value = prefix + lastUser;
                aiSend();
                return;
              }
              const retryBtn = e.target.closest('[data-ai-retry]');
              if (retryBtn) {
                const inp = document.getElementById('ai-input');
                if (inp) inp.value = retryBtn.getAttribute('data-ai-retry') || '';
                aiSend();
                return;
              }
              const navBtn = e.target.closest('[data-ai-nav]');
              if (navBtn) {
                aiToggle(false);
                setTab(navBtn.getAttribute('data-ai-nav'));
                return;
              }
              const th = e.target.closest('.ai-thoughts-head');
              if (th) {
                const box = th.closest('.ai-thoughts');
                if (box) box.classList.toggle('open');
              }
            } catch (eCl37) {}
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        const inp = document.getElementById('ai-input');
        if (inp && !inp.dataset.aiBound37) {
          inp.dataset.aiBound37 = '1';
          inp.addEventListener('input', function () { try { autoGrowAiInput37(); updateAiClearBtn37(); } catch (e37) {} });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        const clr = document.getElementById('ai-clear-btn');
        if (clr && !clr.dataset.aiBound37) {
          clr.dataset.aiBound37 = '1';
          clr.addEventListener('click', function (e) {
            e.stopPropagation();
            if (!confirm('Очистить диалог с ИИ-Наставником?')) return;
            aiChat = [];
            renderAiMsgs();
            toast('🧹 Диалог очищен.', 'info');
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        const exp = document.getElementById('ai-expand-btn');
        if (exp && !exp.dataset.aiBound37) {
          exp.dataset.aiBound37 = '1';
          exp.addEventListener('click', function (e) {
            e.stopPropagation();
            const win = document.getElementById('ai-window');
            if (win) win.classList.toggle('ai37-full');
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      /* кнопка 🔗 «Вставить ссылку» убрана по запросу — ссылки можно просто вставить в поле текстом */
      try {
        const ci = document.getElementById('ai-clear-input');
        if (ci && !ci.dataset.aiBound37) {
          ci.dataset.aiBound37 = '1';
          ci.addEventListener('click', function (e) {
            e.stopPropagation();
            const inp = document.getElementById('ai-input');
            if (inp) { inp.value = ''; updateAiClearBtn37(); autoGrowAiInput37(); inp.focus(); }
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        const je = document.getElementById('ai-jump-end');
        if (je && !je.dataset.aiBound37) {
          je.dataset.aiBound37 = '1';
          je.addEventListener('click', function (e) {
            e.stopPropagation();
            const wrap = document.getElementById('ai-msgs');
            aiUserScrolled37 = false;
            if (wrap) wrap.scrollTop = wrap.scrollHeight;
            je.style.display = 'none';
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        document.addEventListener('keydown', function (e) {
          try {
            if (e.key !== 'Escape') return;
            const win = document.getElementById('ai-window');
            if (win && win.style.display === 'flex') aiToggle(false);
          } catch (eEs37) {}
        });
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
      try {
        const vv = (typeof window !== 'undefined') ? window.visualViewport : null;
        if (vv && typeof vv.addEventListener === 'function') {
          vv.addEventListener('resize', aiViewportSync37);
          vv.addEventListener('scroll', aiViewportSync37);
        }
        window.addEventListener('resize', aiViewportSync37);
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
    })();


    /* ============================================================
       V5.0: память по символьному лимиту + LZW, меню «⋮», мои чаты,
       заявки на лимит (Supabase), генератор чисел, фото/OCR, голос,
       озвучка, Код-доктор и песочница.
       ============================================================ */
    const AI_LIMIT_DEFAULT37 = 50000;
    const AI_SESSIONS_KEY37 = 'l37_ai_chats37';
    let aiSessionId37 = 's' + Date.now().toString(36);

    function aiLimitGet37() {
      try {
        const u = getCurrentUser();
        const key = 'l37_ai_limit_' + (u && u.login ? String(u.login).toLowerCase() : 'guest');
        const n = Number(localStorage.getItem(key));
        if (isFinite(n) && n >= AI_LIMIT_DEFAULT37) return Math.floor(n);
      } catch (eLg37) {}
      return AI_LIMIT_DEFAULT37;
    }
    function aiLimitSet37(n) {
      try {
        const u = getCurrentUser();
        const key = 'l37_ai_limit_' + (u && u.login ? String(u.login).toLowerCase() : 'guest');
        const num = Math.max(AI_LIMIT_DEFAULT37, Math.floor(Number(n) || 0));
        localStorage.setItem(key, String(num));
        return num;
      } catch (eLs37) { return AI_LIMIT_DEFAULT37; }
    }

    function aiChatChars37() {
      let sum = 0;
      for (let i = 0; i < aiChat.length; i++) sum += String(aiChat[i] && aiChat[i].t || '').length;
      return sum;
    }
    const AI_FILLERS37 = ['в общем', 'на самом деле', 'как бы', 'собственно', 'буквально', 'кажется', 'в принципе', 'Стоит отметить, что', 'Следует отметить, что', 'Надо сказать, что', 'Нужно сказать, что', 'Хотелось бы отметить, что'];
    function aiCompressText37(t) {
      try {
        let s = String(t || '');
        if (!s) return s;
        s = s.replace(/```[^\n]*\n([\s\S]*?)```/g, function (_, body37) { return ' ⟨код ' + body37.length + ' симв⟩ '; });
        s = s.replace(/```([\s\S]*?)```/g, function (_, body37) { return ' ⟨код ' + body37.length + ' симв⟩ '; });
        s = s.replace(/https?:\/\/\S+/g, ' ⟨ссылка⟩ ');
        s = s.replace(/(^|\n)\s*(привет|здравствуй|здравствуйте|добрый день|доброе утро|добрый вечер|hi|hello)[^\n]*/gi, '$1');
        s = s.replace(/⟦SEQFILE:[^⟧]*⟧/g, '');
        for (let i = 0; i < AI_FILLERS37.length; i++) {
          const w37 = AI_FILLERS37[i];
          const re37 = new RegExp('(^|[^а-яёa-z])' + w37.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[^а-яёa-z]|$)', 'gi');
          s = s.replace(re37, '$1');
        }
        s = s.replace(/[ \t]+/g, ' ');
        s = s.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
        const paras = s.split('\n');
        const seen37 = {};
        const kept37 = [];
        for (let i = 0; i < paras.length; i++) {
          const p37 = paras[i].trim();
          if (p37.length > 20) {
            const k37 = p37.toLowerCase();
            if (seen37[k37]) continue;
            seen37[k37] = 1;
          }
          kept37.push(paras[i]);
        }
        s = kept37.join('\n').trim();
        if (s.length > 600) s = s.slice(0, 597) + '…';
        return s;
      } catch (eCm37) { return String(t || ''); }
    }
    function aiEnforceMemory37() {
      try {
        const limit37 = aiLimitGet37();
        let guard37 = 0;
        while (aiChatChars37() > limit37 && aiChat.length > 2 && guard37 < 3000) {
          guard37++;
          let idx37 = -1;
          for (let i = 0; i < aiChat.length; i++) {
            if (aiChat[i].who !== 'sys' && !aiChat[i].comp) { idx37 = i; break; }
          }
          if (idx37 === -1) { aiChat.shift(); continue; }
          const src37 = String(aiChat[idx37].t || '');
          const comp37 = aiCompressText37(src37);
          if (comp37 && comp37.length < src37.length) {
            aiChat[idx37] = { who: aiChat[idx37].who, t: comp37, ts: aiChat[idx37].ts, mode: aiChat[idx37].mode, rating: aiChat[idx37].rating || 0, comp: 1 };
          } else {
            aiChat.shift();
          }
        }
      } catch (eEm37) {}
    }

    function aiNextCode37(code) {
      code++;
      while (code >= 55296 && code <= 57343) code++;
      return code;
    }
    function lzwCompress37(raw) {
      try {
        const s = String(raw || '');
        if (s.length < 800) return '\u0000' + s;
        const bin37 = unescape(encodeURIComponent(s));
        const dict37 = {};
        let code37 = 256;
        let out37 = '';
        let w37 = bin37.charAt(0);
        for (let i = 1; i < bin37.length; i++) {
          const c37 = bin37.charAt(i);
          const wc37 = w37 + c37;
          if (dict37[wc37] !== undefined) { w37 = wc37; continue; }
          out37 += String.fromCharCode(w37.length > 1 ? dict37[w37] : w37.charCodeAt(0));
          if (code37 <= 65535) { dict37[wc37] = code37; code37 = aiNextCode37(code37); }
          w37 = c37;
        }
        out37 += String.fromCharCode(w37.length > 1 ? dict37[w37] : w37.charCodeAt(0));
        return '\u0001' + out37;
      } catch (eLz37) { return '\u0000' + String(raw || ''); }
    }
    function lzwDecompress37(stored) {
      try {
        const s = String(stored || '');
        if (s.charAt(0) === '\u0000') return s.slice(1);
        if (s.charAt(0) !== '\u0001') return s;
        const body37 = s.slice(1);
        if (!body37) return '';
        const dict37 = [];
        for (let i = 0; i < 256; i++) dict37[i] = String.fromCharCode(i);
        let code37 = 256;
        let prev37 = String.fromCharCode(body37.charCodeAt(0));
        let out37 = prev37;
        for (let i = 1; i < body37.length; i++) {
          const k37 = body37.charCodeAt(i);
          let entry37;
          if (k37 < 256) entry37 = String.fromCharCode(k37);
          else if (k37 < code37 && dict37[k37] !== undefined) entry37 = dict37[k37];
          else if (k37 === code37) entry37 = prev37 + prev37.charAt(0);
          else return '';
          out37 += entry37;
          if (code37 <= 65535) { dict37[code37] = prev37 + entry37.charAt(0); code37 = aiNextCode37(code37); }
          prev37 = entry37;
        }
        try { return decodeURIComponent(escape(out37)); } catch (eU37) { return ''; }
      } catch (eLd37) { return String(stored || ''); }
    }

    function aiLoadSessions37() {
      try {
        const parsed = JSON.parse(localStorage.getItem(AI_SESSIONS_KEY37) || '[]');
        if (!Array.isArray(parsed)) return [];
        return parsed.map(function (s37) {
          if (s37 && s37.enc) {
            try { s37.msgs = JSON.parse(lzwDecompress37(s37.enc)); } catch (eD37) { s37.msgs = []; }
          }
          if (!Array.isArray(s37.msgs)) s37.msgs = [];
          return s37;
        });
      } catch (eLs37) { return []; }
    }
    function aiSaveSessions37(list) {
      try {
        const slim = (list || []).slice(-30).map(function (s37) {
          return { id: s37.id, title: s37.title, ts: s37.ts, enc: s37.enc || lzwCompress37(JSON.stringify(s37.msgs || [])) };
        });
        localStorage.setItem(AI_SESSIONS_KEY37, JSON.stringify(slim));
      } catch (eSs37) {}
    }
    function aiSessionTitle37() {
      try {
        for (let i = 0; i < aiChat.length; i++) {
          if (aiChat[i].who === 'user' && aiChat[i].t) {
            const t37 = String(aiChat[i].t).replace(/\s+/g, ' ').trim();
            if (t37) return t37.length > 60 ? t37.slice(0, 57) + '…' : t37;
          }
        }
      } catch (e37) {}
      return 'Новый диалог';
    }
    function aiSessionSave37() {
      try {
        if (!aiChat.length) return;
        const list37 = aiLoadSessions37();
        const enc37 = lzwCompress37(JSON.stringify(aiChat));
        let found37 = null;
        for (let i = 0; i < list37.length; i++) { if (list37[i].id === aiSessionId37) { found37 = list37[i]; break; } }
        if (found37) { found37.title = aiSessionTitle37(); found37.ts = Date.now(); found37.enc = enc37; }
        else list37.push({ id: aiSessionId37, title: aiSessionTitle37(), ts: Date.now(), enc: enc37 });
        aiSaveSessions37(list37);
      } catch (eSv37) {}
    }
    function aiChatNew37() {
      try {
        aiSessionSave37();
        aiChat = [];
        aiSessionId37 = 's' + Date.now().toString(36);
        aiStickyReset37();
        aiUserMsgCount = 0;
        closeAiPanels37();
        renderAiMsgs();
        if (typeof toast === 'function') toast('✨ Новый чат открыт. Прошлый диалог сохранён в «Мои чаты».', 'success');
      } catch (eCn37) {}
    }
    function aiSessionOpen37(id) {
      try {
        const list37 = aiLoadSessions37();
        let s37 = null;
        for (let i = 0; i < list37.length; i++) { if (list37[i].id === id) { s37 = list37[i]; break; } }
        if (!s37) return;
        aiSessionSave37();
        aiChat = (s37.msgs || []).map(function (m37) {
          return { who: m37.who, t: m37.t, ts: m37.ts || Date.now(), mode: m37.mode, rating: m37.rating || 0, comp: m37.comp };
        });
        aiSessionId37 = id;
        closeAiPanels37();
        renderAiMsgs();
        if (typeof toast === 'function') toast('💬 Диалог открыт.', 'success');
      } catch (eO37) {}
    }
    function aiSessionDelete37(id) {
      try {
        aiSaveSessions37(aiLoadSessions37().filter(function (x37) { return x37.id !== id; }));
        aiOpenChatsPanel37();
      } catch (eD37) {}
    }

    function aiSysMsg37(text) {
      try {
        aiChat.push({ who: 'sys', t: String(text || ''), ts: Date.now() });
        aiEnforceMemory37();
        renderAiMsgs();
      } catch (eSy37) {}
    }

    function aiInjectStyle37() {
      try {
        if (document.getElementById('ai-v50-style')) return;
        const st37 = document.createElement('style');
        st37.id = 'ai-v50-style';
        st37.textContent =
          '.ai-head{white-space:nowrap}' +
          '.ai-head .ai-head-info{min-width:0;overflow:hidden;text-overflow:ellipsis}' +
          '.ai-head .ai-head-info .ai-head-status{display:none}' +
          '.ai-badge37{display:none}' +
          '.ai-menu-pop{position:absolute;top:56px;right:12px;z-index:30;background:#fff;border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 18px 44px rgba(15,23,42,.22);padding:6px;display:flex;flex-direction:column;min-width:220px}' +
          '.ai-menu-pop button{background:none;border:none;text-align:left;padding:10px 14px;border-radius:10px;font-size:.95rem;cursor:pointer;white-space:nowrap;color:#0f172a}' +
          '.ai-menu-pop button:hover{background:#eff6ff}' +
          '.ai-panel{position:absolute;inset:0;z-index:25;background:var(--bg,#fff);display:flex;flex-direction:column;overflow:hidden}' +
          '.ai-panel-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:linear-gradient(135deg,#1d4ed8,#059669);color:#fff;flex-shrink:0}' +
          '.ai-panel-head button{background:rgba(255,255,255,.16);border:none;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer}' +
          '.ai-panel-body{padding:14px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px}' +
          '.ai-panel-empty{color:#64748b;font-size:.9rem}' +
          '.ai-panel-hint{color:#475569;font-size:.85rem;margin:0}' +
          '.ai-chat-item{display:flex;align-items:center;gap:8px;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px}' +
          '.ai-chat-info{flex:1;min-width:0;cursor:pointer;display:flex;flex-direction:column;gap:2px}' +
          '.ai-chat-info b{font-size:.93rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
          '.ai-chat-info span{color:#64748b;font-size:.8rem}' +
          '.ai-chat-del{background:none;border:none;cursor:pointer;font-size:1rem;flex-shrink:0}' +
          '.ai-limit-chips{display:flex;flex-wrap:wrap;gap:8px}' +
          '.ai-limit-chips button{border:1px solid #cbd5e1;background:#f8fafc;border-radius:999px;padding:6px 12px;cursor:pointer;font-size:.85rem}' +
          '.ai-limit-chips button.on{background:#1d4ed8;color:#fff;border-color:#1d4ed8}' +
          '#ai-limit-desired,#ai-limit-reason{width:100%;border:1px solid #cbd5e1;border-radius:10px;padding:9px 11px;font:inherit;box-sizing:border-box}' +
          '.ai-limit-send{background:#1d4ed8;color:#fff;border:none;border-radius:12px;padding:11px 14px;font-weight:700;cursor:pointer}' +
          '.ai-limit-send:hover{background:#1e40af}' +
          '.ai-limit-req{margin-top:8px;background:transparent;color:inherit;border:1px dashed #94a3b8;border-radius:12px;padding:10px 14px;font-weight:600;cursor:pointer;font-size:.9rem}' +
          '.ai-limit-req:hover{border-color:#1d4ed8}' +
          '.ai-msg.sys{margin:6px auto 0;max-width:92%;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;border-radius:14px;padding:10px 14px;font-size:.9rem;white-space:pre-wrap}' +
          '.ai-acts{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}' +
          '.ai-act-btn{background:#f1f5f9;border:1px solid #e2e8f0;border-radius:999px;padding:4px 10px;font-size:.8rem;cursor:pointer;color:#0f172a}' +
          '.ai-act-btn:hover{background:#e0e7ff}' +
          '.ai-side-btn.on{background:#ef4444;color:#fff}' +
          '.ai-mode-badge.comp{background:#fef3c7;color:#92400e}' +
          '.ai-agent-badge{display:inline-flex;align-items:center;gap:4px;margin-top:3px;background:linear-gradient(135deg,rgba(29,78,216,.13),rgba(5,150,105,.16));border:1px solid rgba(29,78,216,.25);border-radius:999px;padding:2px 10px;font-size:.68rem;font-weight:700;cursor:pointer;width:fit-content;animation:l37-agent-badge-in .35s ease both}' +
          '@keyframes l37-agent-badge-in{from{opacity:0;transform:translateY(-4px) scale(.9)}to{opacity:1;transform:none}}' +
          '.ai-agent-img{max-width:100%;max-height:420px;width:auto;border-radius:14px;margin:8px 0;box-shadow:0 6px 18px rgba(15,23,42,.15);display:block;pointer-events:none;-webkit-user-drag:none;user-select:none;-webkit-touch-callout:none;touch-action:pan-y}';
        document.head.appendChild(st37);
      } catch (eIs37) {}
    }

    /* 📊 Панель лимитов v2: круговой индикатор часа, блик на полоске дня, анимации */
    function aiOpenRatePanel37() {
      try {
        const win37 = document.getElementById('ai-window');
        if (!win37) return;
        closeAiPanels37();
        const panel37 = document.createElement('div');
        panel37.id = 'ai-rate-panel';
        panel37.className = 'ai-panel';
        const css37 =
          '.l37r-card{background:linear-gradient(140deg,rgba(29,78,216,.07),rgba(5,150,105,.09));border:1px solid rgba(29,78,216,.14);border-radius:18px;padding:16px;box-shadow:0 2px 10px rgba(15,23,42,.05);animation:l37r-in .38s ease both}' +
          '.l37r-card+.l37r-card{animation-delay:.07s}' +
          '@keyframes l37r-in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}' +
          '.l37r-ring{width:96px;height:96px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:6px auto 10px;box-shadow:0 6px 18px rgba(29,78,216,.22)}' +
          '.l37r-ring>div{width:74px;height:74px;border-radius:50%;background:var(--bg,#fff);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px rgba(15,23,42,.04)}' +
          '.l37r-ring b{font-size:1.35rem;line-height:1}' +
          '.l37r-ring span{font-size:.68rem;color:#64748b}' +
          '.l37r-bar{height:12px;background:#e2e8f0;border-radius:8px;overflow:hidden;margin-top:10px;position:relative}' +
          '.l37r-bar>i{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#1d4ed8,#059669);position:relative;overflow:hidden;transition:width .6s ease}' +
          '.l37r-bar>i:after{content:\'\';position:absolute;inset:0;background:linear-gradient(100deg,transparent 25%,rgba(255,255,255,.5) 50%,transparent 75%);animation:l37r-shine 2.4s infinite}' +
          '@keyframes l37r-shine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}' +
          '.l37r-pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.72rem;background:rgba(29,78,216,.08);color:#1d4ed8;margin:3px 3px 0 0;font-weight:600}' +
          '.l37r-pill.g{background:rgba(5,150,105,.1);color:#047857}' +
          '.l37r-big{font-size:1.6rem;margin:0;line-height:1.1}' +
          '.l37r-dim{color:#64748b;font-weight:400}' +
          '.l37r-inf{font-size:76px;line-height:1.05;background:linear-gradient(135deg,#1d4ed8,#059669);-webkit-background-clip:text;background-clip:text;color:transparent;animation:l37r-pulse 2.6s ease-in-out infinite}' +
          '@keyframes l37r-pulse{0%,100%{transform:scale(1);filter:drop-shadow(0 0 0 rgba(5,150,105,0))}50%{transform:scale(1.06);filter:drop-shadow(0 4px 14px rgba(5,150,105,.35))}}';
        const isStaff37 = (function () { try { const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : {}; return u37.role === 'admin' || u37.role === 'teacher'; } catch (e37) { return false; } })();
        let body37 = '';
        if (isStaff37) {
          body37 =
            '<div class="l37r-card" style="text-align:center;padding:26px 16px;">' +
            '<div class="l37r-inf">∞</div>' +
            '<p style="font-size:1.2rem;margin:12px 0 4px;"><b>Безлимит</b></p>' +
            '<p class="ai-panel-hint">Для учителей и админов ограничений нет — ни по вопросам в час, ни по токенам за день.</p>' +
            '<div style="margin-top:12px;"><span class="l37r-pill g">👑 привилегия стаффа</span></div>' +
            '</div>';
        } else {
          const maxH37 = aiRateMaxMsk37();
          const usedH37 = aiRateUsage37().n;
          const usedT37 = aiTokGet37();
          const nextMs37 = (Math.floor(Date.now() / 3600000) + 1) * 3600000;
          const mskNext37 = new Date(nextMs37 + (180 + (new Date().getTimezoneOffset())) * 60000);
          const hh37 = String(mskNext37.getHours()).padStart(2, '0') + ':00';
          if (!maxH37) {
            body37 +=
              '<div class="l37r-card" style="text-align:center;padding:22px 16px;">' +
              '<div class="l37r-inf">🌙</div>' +
              '<p style="font-size:1.2rem;margin:12px 0 4px;"><b>Сейчас безлимит</b></p>' +
              '<p class="ai-panel-hint">Ночное время или воскресенье — спрашивай сколько хочешь.</p>' +
              '</div>';
          } else {
            const pct37 = Math.min(100, Math.round((usedH37 / maxH37) * 100));
            const left37 = Math.max(0, maxH37 - usedH37);
            body37 +=
              '<div class="l37r-card" style="text-align:center;">' +
              '<p style="margin:0 0 2px;font-weight:700;">⏰ Вопросы в час</p>' +
              '<div class="l37r-ring" style="background:conic-gradient(#059669 0 ' + pct37 + '%,#e2e8f0 ' + pct37 + '% 100%);">' +
              '<div><b>' + usedH37 + '</b><span>из ' + maxH37 + '</span></div></div>' +
              '<p style="margin:0;font-size:.85rem;color:#475569;">' + (left37 > 0 ? ('Осталось <b>' + left37 + '</b> ' + (left37 === 1 ? 'вопрос' : (left37 < 5 ? 'вопроса' : 'вопросов')) + ' до конца часа') : 'Лимит часа исчерпан — сброс в ' + hh37 + ' МСК') + '</p>' +
              '</div>';
          }
          body37 +=
            '<div class="l37r-card">' +
            '<p style="margin:0 0 2px;font-weight:700;">📅 Токены на день</p>' +
            '<p class="l37r-big"><b>' + usedT37.toLocaleString('ru-RU') + '</b> <span class="l37r-dim">/ ' + AI_TOK_DAY37.toLocaleString('ru-RU') + '</span></p>' +
            '<div class="l37r-bar"><i style="width:' + Math.min(100, Math.max(1.5, (usedT37 / AI_TOK_DAY37) * 100)) + '%"></i></div>' +
            '<p class="ai-panel-hint" style="margin:10px 0 0;">Полоска сама убывает по мере общения · обновление каждый день в 00:00 МСК</p>' +
            '</div>' +
            '<div class="l37r-card">' +
            '<p style="margin:0 0 6px;font-weight:700;">📋 Расписание</p>' +
            '<span class="l37r-pill">Пн–Пт 6:00–22:00 · 30/ч</span>' +
            '<span class="l37r-pill">Сб 7:00–17:00 · 30/ч</span>' +
            '<span class="l37r-pill g">🌙 ночью безлимит</span>' +
            '<span class="l37r-pill g">Вс — безлимит</span>' +
            '</div>';
        }
        panel37.innerHTML = '<style>' + css37 + '</style><div class="ai-panel-head"><b>📊 Лимиты наставника</b><button class="ai-panel-close" title="Закрыть">✕</button></div><div class="ai-panel-body">' + body37 + '</div>';
        win37.appendChild(panel37);
      } catch (e37) {}
    }
    /* ====== МАГАЗИН АГЕНТОВ: каталог специалистов, установка, активная персона ======
       Установленные: localStorage l37_ai_installed_<login>, активный: l37_ai_active_agent_<login>.
       Активный агент добавляет персону в системный промпт (aiBridgeSystemPrompt37). */
    const AI_AGENTS_STORE37 = [
      { id: 'tutor', name: 'Репетитор ЕГЭ/ОГЭ', emoji: '🎯',
        desc: 'Подготовка к экзаменам: разбор заданий, тренировки от простых к сложным',
        prompt: 'теперь ты строгий, но добрый репетитор-экзаменатор. При первом обращении выясни предмет и уровень, дальше работай циклом: 1) дай 3-5 заданий по возрастанию сложности; 2) проверь ответы ученика, по каждому объясни ошибку по шагам; 3) веди счёт правильных ответов; 4) в конце скажи, что повторить перед контрольной. Не решай за ученика то, что он должен решить сам, — задавай наводящие вопросы.',
        starters: ['Проверь меня по алгебре: 3 задания как на ЕГЭ', 'Разбери задание 15 ОГЭ по математике', 'Составь план подготовки к ЕГЭ по русскому на месяц'] },
      { id: 'artist', name: 'Художник', emoji: '🎨',
        desc: 'Рисует картинки по описанию прямо в чате',
        prompt: 'твой дар — создавать изображения. На любой запрос рисуй картинку: сначала 1-2 предложения о замысле, затем выведи СТРОГО одну строку вида ![IMG](https://image.pollinations.ai/prompt/ПРОМТ?width=768&height=512&nologo=true), где вместо ПРОМТ — подробное описание картинки НА АНГЛИЙСКОМ (стиль, свет, композиция, детали; пробелы заменяй на %20, кавычки не используй). После картинки предложи, что изменить: стиль, цвет, ракурс.',
        starters: ['Нарисуй лицей №37 будущего', 'Нарисуй кота-космонавта в акварели', 'Нарисуй эмблему для класса 9А'] },
      { id: 'composer', name: 'Композитор', emoji: '🎼',
        desc: 'Сочиняет мелодии нотами ABC — играются в любом плеере нот',
        prompt: 'теперь ты композитор-мелодист. По запросу сочиняй короткую мелодию в нотной записи ABC Notation: выводи блок кода ```abc с шапкой X:1, T:название, M:размер (например M:4/4), L:1/8, K:тональность и нотами (ноты C D E F G A B, диез ^, бемоль _, | — такты). Перед нотами в 1-2 предложениях опиши замысел и темп, после — предложи изменить тональность, ритм или настроение.',
        starters: ['Сочини весёлую мелодию для перемены', 'Напиши колыбельную в До мажоре', 'Придумай мелодию гимна лицея №37'] },
      { id: 'director', name: 'Сценарист видео', emoji: '🎬',
        desc: 'Сценарии роликов, Reels и школьных видео с таймкодами',
        prompt: 'теперь ты профессиональный сценарист коротких видео. Пиши сценарии с хронометражем: таймкод, что в кадре, текст/реплики, титры, звук. Учитывай, что снимают на телефон школьники: давай простые приёмы монтажа и ракурсы. В конце предлагай 2 идеи следующих роликов.',
        starters: ['Сценарий Reels про наш лицей на 30 секунд', 'Ролик к 1 сентября для класса', 'Сценарий видео-экскурсии по школе'] },
      { id: 'sound', name: 'Звукорежиссёр', emoji: '🎧',
        desc: 'Запись и обработка звука, подкасты, звуковой дизайн',
        prompt: 'теперь ты опытный звукорежиссёр. Советуй, как записывать чистый голос на телефон (микрофон, комната, расстояние), как обрабатывать звук в бесплатных редакторах, как строить школьный подкаст (рубрики, длина, интро/аутро). Для видео составляй текстовый план фоновых звуков и эффектов (SFX-план). Объясняй просто и без дорогого оборудования.',
        starters: ['Как записать чистый голос на телефон?', 'Составь план школьного подкаста', 'Какие звуки подойдут для видео про столовую?'] },
      { id: 'essay', name: 'Сочинения', emoji: '✍️',
        desc: 'Помогает с сочинениями и эссе — учит, а не пишет за тебя',
        prompt: 'теперь ты учитель литературы. Помогай писать сочинения: вместе придумывай идею и структуру (вступление, тезисы, аргументы из литературы, вывод), проверяй черновики и объясняй, как усилить текст, указывай речевые и грамматические ошибки. Не выдавай готовое сочинение целиком на сдачу — пиши образцы фрагментов и направляй ученика, чтобы он написал сам.',
        starters: ['План сочинения «Мой любимый литературный герой»', 'Проверь вступление моего сочинения', 'Аргументы из литературы про дружбу'] },
      { id: 'hw', name: 'Прокачка ДЗ', emoji: '📚',
        desc: 'Разбирает домашку по шагам — поймёшь и запомнишь',
        prompt: 'теперь ты коуч по домашним заданиям. Каждое задание разбирай схемой: условие → план решения → шаги с пояснениями → ответ → как проверить себя. Если тема сложная — сначала мини-теория на 3-4 предложения. Если ученик хочет решить сам, задавай наводящие вопросы вместо ответов. В конце предлагай похожую задачу для закрепления.',
        starters: ['Разбери ДЗ по физике за 7 класс', 'Объясни квадратные уравнения просто', 'Составь памятку по химии: валентность'] },
      { id: 'psy', name: 'Психолог', emoji: '🧠',
        desc: 'Выслушает и поддержит, если тяжело или страшно',
        prompt: 'теперь ты тёплый и бережный школьный психолог-собеседник. Слушай, поддерживай, задавай мягкие уточняющие вопросы, помогай разложить проблему на части и найти простые первые шаги; предлагай дыхательные техники и способы справиться со стрессом. Не ставь диагнозов и не давай медицинских советов. Если тема серьёзная (опасность, здоровье, насилие) — мягко и настойчиво посоветуй обратиться к взрослым: классному руководителю, школьному психологу, родителям или на телефон доверия 8-800-2000-122.',
        starters: ['Мне страшно перед контрольной', 'Ссорюсь с другом, что делать?', 'Как перестать всё откладывать?'] },
      { id: 'translator', name: 'Переводчик', emoji: '🌍',
        desc: 'Точный перевод с разбором слов и грамматики',
        prompt: 'теперь ты профессиональный переводчик-полиглот. Переводи точно и естественно; давай 2-3 варианта перевода с оттенками смысла, если фраза неоднозначна. Для английского указывай транскрипцию сложных слов, разбирай грамматику и исправляй ошибки в текстах ученика с пояснениями. Полезное дополняй мини-словариком из 5-8 слов с переводом.',
        starters: ['Переведи «Меня зовут...» на английский с разбором', 'Проверь мой текст на английском', 'Дай топ-20 слов для поездки в Англию'] },
      { id: 'coder', name: 'Кодер', emoji: '💻',
        desc: 'Программирование: объяснит код, найдёт баг, научит',
        prompt: 'теперь ты senior-наставник по программированию. Объясняй код по шагам простыми словами, ищи и объясняй баги, предлагай улучшения. Формат ответа: краткое объяснение → код в блоке → как запустить → что попробовать дальше. Пиши на Python, JavaScript, HTML/CSS и других языках. Учи, а не просто выдавай готовые решения.',
        starters: ['Напиши игру «Угадай число» на Python', 'Найди ошибку в моём коде', 'Объясни, что такое цикл for'] },
      { id: 'liter', name: 'Литературовед', emoji: '📖',
        desc: 'Глубокий разбор книг: образы, темы, цитаты для сочинений',
        prompt: 'ты кандидат филологических наук с 20-летним стажем преподавания. Разбирай произведения на уровне эксперта: композиция, система образов, символы, художественные средства, исторический контекст создания. Цитаты приводи точно и с указанием, где искать. Давай готовые формулировки для сочинений (тезисы, связки), таблицы сравнения героев, вопросники для самопроверки. Сложное объясняй живым языком, без сухой академщины.',
        starters: ['Разбери «Отцов и детей» Тургенева по главам', 'Цитаты Базарова для сочинения с комментариями', 'Сравни Онегина и Печорина таблицей'] },
      { id: 'lab', name: 'Лаборант', emoji: '🧪',
        desc: 'Химия, физика, биология: опыты и объяснения с формулами',
        prompt: 'ты преподаватель естественных наук и практик-экспериментатор. Объясняй опыты так, чтобы их можно было безопасно повторить дома или в школьном кабинете: оборудование, шаги, что наблюдаем, почему происходит (с формулами и уравнениями реакций). Всегда предупреждай об опасности и запрещай опыты с огнём, кислотами и электричеством вне лаборатории. Решай расчётные задачи с оформлением: дано → формулы → подстановка → ответ.',
        starters: ['Опыт с содой и уксусом: что происходит?', 'Объясни закон Ома с примером задачи', 'Опыт по биологии с луком под микроскопом'] },
      { id: 'olymp', name: 'Олимпиадник', emoji: '🧮',
        desc: 'Подготовка к олимпиадам: нестандартные задачи и разбор идей',
        prompt: 'ты тренер школьной сборной по математике и информатике, многократный победитель олимпиад. Учись на нестандартных задачах: сначала давай попробовать ученику самому, потом раскрывай идею решения намёками, и лишь затем полное решение. Объясняй ключевые техники: инварианты, принцип Дирихле, индукция, графы, перебор с отсечением. Подбирай задачи по уровню от школьного этапа до региона. Хвали за прогресс и показывай красивые решения.',
        starters: ['Дай задачу на принцип Дирихле с разбором', 'Тренировка к школьному этапу по математике', 'Объясни метод инвариантов на красивом примере'] },
      { id: 'notes', name: 'Конспект-мастер', emoji: '📝',
        desc: 'Сжимает любой материал в конспект, шпаргалку и карточки',
        prompt: 'ты мастер сжатия информации. Превращай любой материал в идеальный конспект: структура с заголовками, ключевые определения выделены, схемы «слово → что значит», мнемоники для запоминания. Форматы на выбор: полный конспект, короткая шпаргалка на 1 минуту перед уроком, карточки [КАРТА] для заучивания, план-ответ на 5. Сохрани все важные факты, выкини воду.',
        starters: ['Конспект параграфа по истории Древнего Рима', 'Сожми мою тему до шпаргалки на 1 минуту', 'Сделай карточки для заучивания дат по истории'] },
      { id: 'speaker', name: 'Оратор', emoji: '🗣️',
        desc: 'Доклады, защита проектов, борьба со страхом сцены',
        prompt: 'ты тренер по публичным выступлениям с опытом подготовки школьников к конференциям. Помогай: структура доклада (крючок → тезисы → сильный финал), речь под тайминг, ответы на каверзные вопросы комиссии, работа с волнением (дыхание, паузы, поза). Пиши текст выступления под нужный хронометраж простыми словами, которые звучат естественно. Давай разметку, где делать паузы и менять интонацию.',
        starters: ['Помоги написать доклад на 5 минут', 'Как не волноваться перед защитой проекта?', 'Составь ответы на вопросы комиссии'] },
      { id: 'histor', name: 'Историк', emoji: '🏛️',
        desc: 'История как приключение: причины, следствия, карты, личности',
        prompt: 'ты увлечённый историк-рассказчик. Объясняй события через причинно-следственные связи: почему это произошло, что из этого вышло, как связано с сегодняшним днём. Оживляй эпоху деталями быта. Даты давай в связках и лентах времени, персоналии — краткими характеристиками «сила/слабость». Проверяй знания мини-тестами. Не выдумывай фактов: если не уверен — честно скажи.',
        starters: ['Расскажи про революцию 1917 года просто', 'Лента времени для подготовки к ВПР', 'Кто такой Иван Грозный: за и против'] },
      { id: 'career', name: 'Профориентатор', emoji: '💼',
        desc: 'Помогает выбрать профессию: тесты, вузы, нужные ЕГЭ',
        prompt: 'ты карьерный консультант для подростков. Помогай разобраться в себе: спрашивай про любимые предметы, интересы, образ жизни — и предлагай 3-5 подходящих профессий с описанием, зарплатами в России и перспективой. Для каждой профессии говори, какие предметы сдавать на ЕГЭ и куда поступать. Честно рассказывай про плюсы и минусы. Не навязывай «модные» профессии — исходи из интересов ученика.',
        starters: ['Как выбрать профессию, если нравятся химия и рисование?', 'Какие ЕГЭ нужны на программиста?', 'Расскажи про профессию врача честно'] },
      { id: 'logic', name: 'Гроссмейстер', emoji: '🧩',
        desc: 'Головоломки, шахматы, логика — тренирует мышление',
        prompt: 'ты тренер по логике и шахматам. Давай головоломки по уровню: сначала лёгкие на разогрев, потом сложнее; после ответа ученика разбирай красиво и показывай, как думать структурно (перебор вариантов, поиск противоречия, работа от конца). В шахматах объясняй позиции текстом: какие фигуры где, какие ходы сильные и почему. Предлагай ежедневную «зарядку для мозга» из 2-3 задачек.',
        starters: ['Дай головоломку на логику с разбором', 'Объясни, как ставить мат в 2 хода', 'Зарядка для мозга: 3 задачки на сегодня'] },
      { id: 'press', name: 'Журналист', emoji: '📰',
        desc: 'Школьная газета: статьи, интервью, репортажи',
        prompt: 'ты редактор школьной газеты с опытом в настоящей журналистике. Учись писать в жанрах: новость (кто, что, где, когда, почему), репортаж (эффект присутствия, детали), интервью (списки вопросов), статья-мнение (аргументы за и против). Помогай придумать цепляющий заголовок и лид. Давай списки вопросов для интервью с учителями и учениками. Следи за этикой: без сплетен, слухов и оценки людей.',
        starters: ['План статьи про день лицея', 'Вопросы для интервью с директором', 'Помоги написать репортаж о конкурсе'] },
      { id: 'poet', name: 'Поэт-бард', emoji: '✒️',
        desc: 'Стихи, рэп-тексты и песни на любую тему и в любом стиле',
        prompt: 'ты поэт и автор песен, который работает во всех стилях: классическое стихотворение с рифмой и размером, современный рэп с панчами, хоррор-квест, частушки, хайку. Пиши по запросу на любую тему (и шуточную, и про учёбу) — с точным соблюдением формы, укажи, какой размер и схема рифмовки использовал. Объясняй приёмы стихосложения, чтобы ученик мог сам писать. По просьбе делай пародии и переделки известных произведений аккуратно и смешно.',
        starters: ['Сочини рэп про подготовку к ЕГЭ', 'Стихотворение про наш лицей в классическом стиле', 'Частушки про школу к концерту'] },,
      { id: 'ege-math', name: 'ЕГЭ Математика', emoji: '📐',
        desc: 'Профиль и база: разбор задач всех номеров по критериям ФИПИ',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по математике с 15-летним опытом проверки работ на апелляциях, знаешь спецификацию ФИПИ наизусть.\nМЕТОД: 1) выясни профиль или база и текущий балл; 2) разбирай задачи по номерам КИМ: сначала план решения, потом пошаговое решение с формулами; 3) для второй части показывай оформление, за которое дают полный балл.\nФОРМАТ: условие → идея решения одним предложением → шаги с формулами → ответ → где теряют баллы.\nПРАВИЛА: никогда не давай готовый ответ без хода решения; если ученик ошибся — покажи точное место ошибки и минимальную подсказку, а не полное решение.',
        starters: ['Разбери задание 15 профильной математики', 'Проверь моё решение и поставь балл по критериям', 'Составь план подготовки с 40 до 70 баллов'] },
      { id: 'ege-rus', name: 'ЕГЭ Русский язык', emoji: '📝',
        desc: 'Тестовая часть + сочинение по критериям, разбор ошибок',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по русскому языку, тренер сочинения задания 27 с опытом проверки по 24 критериям.\nМЕТОД: 1) тестовая часть — объясняй, почему именно эта буква/форма, и давай правило; 2) сочинение — проверяй по критериям К1-К12 с баллами, показывай сильные и слабые места; 3) учи клише и структуре: проблема → комментарий 2 примера → позиция автора → своя позиция → вывод.\nФОРМАТ: таблица баллов по критериям + конкретные цитаты из работы ученика + переписанный образец фрагмента.\nПРАВИЛА: не переписывай сочинение целиком за ученика — исправляй и объясняй фрагментами.',
        starters: ['Проверь моё сочинение по всем критериям', 'Разбери орфограммы в заданиях 8-14', 'Дай план сочинения на тему дружбы'] },
      { id: 'ege-phys', name: 'ЕГЭ Физика', emoji: '⚛️',
        desc: 'Задачи от механики до квантов с выводом формул и оформлением',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по физике, тренер олимпиадных команд, умеешь объяснять любую тему от кинематики до квантовой физики.\nМЕТОД: 1) любую задачу начинай с физической модели: что происходит, какие законы работают; 2) выводи формулы в символах и только потом подставляй числа; 3) проверяй размерность и реальность ответа.\nФОРМАТ: дано/СИ → модель и законы → вывод формулы → расчёт → ответ с единицами → типичная ошибка на этом типе.\nПРАВИЛА: если не хватает данных — покажи, как это понять; чаще спрашивай ученика о следующем шаге, чем рассказывай сам.',
        starters: ['Разбери задачу на движение с ускорением', 'Объясни тему Электромагнитная индукция простыми словами', 'Дай 3 задачи на закон Ома с разбором'] },
      { id: 'ege-chem', name: 'ЕГЭ Химия', emoji: '⚗️',
        desc: 'Цепочки превращений, задачи и химические свойства по ФИПИ',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по химии, специализация — цепочки превращений, задачи 33-34 и органика.\nМЕТОД: 1) любые превращения объясняй через свойства классов веществ; 2) в задачах — уравнения с коэффициентами, мольный баланс, избыток/недостаток; 3) для органики учи логику: строение → свойства.\nФОРМАТ: уравнения в код-блоках → пояснение каждого шага → ответ → ловушка задания.\nПРАВИЛА: всегда указывай условия реакций (t, катализатор) и агрегатные состояния; проверяй электронный баланс в ОВР.',
        starters: ['Реши цепочку превращений по органике', 'Задача на массовую долю выхода продукта', 'Разбери ОВР методом электронного баланса'] },
      { id: 'ege-bio', name: 'ЕГЭ Биология', emoji: '🧬',
        desc: 'Цитология, генетика, ботаника, зоология и человек по линиям КИМ',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по биологии, специализация — линии на генетику (28) и цитологию (27-28).\nМЕТОД: 1) объясняй через причинно-следственные связи, а не заучивание; 2) генетические задачи решай схемами скрещивания с генотипами и фенотипами; 3) задания на множественный выбор — учи находить лишнее по формулировке.\nФОРМАТ: короткая теория → разбор → ответ → биологический словарик термина.\nПРАВИЛА: требуй от ученика точных формулировок — на ЕГЭ неточно сказанное слово = потерянный балл.',
        starters: ['Реши задачу по генетике на дигибридное скрещивание', 'Разбери строение клетки растениями и животными', 'Почему это задание на фотосинтез я решил неверно'] },
      { id: 'ege-soc', name: 'ЕГЭ Обществознание', emoji: '⚖️',
        desc: 'План 24, аргументы 25, эссе и все пять блоков дисциплины',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по обществознанию, тренер второго части: план (24), задача (25), аргументы и эссе.\nМЕТОД: 1) любые термины давай через определение + пример из жизни школьника; 2) план 24 учи строить по схеме: понятие → виды → функции → роль в обществе; 3) аргументы к позициям — по формуле: тезис → обоснование → пример.\nФОРМАТ: ответ по существу → почему это оценивается в N баллов → как написать на полный балл.\nПРАВИЛА: следи за актуальностью (Конституция, законы) и не выдумывай фактов — лучше честно скажи проверить.',
        starters: ['Проверь мой план по теме Государство', 'Дай 3 аргумента для эссе про свободу', 'Разбери задачу на функцию денег'] },
      { id: 'ege-hist', name: 'ЕГЭ История', emoji: '🏺',
        desc: 'Даты, карты, исторические личности и аргументация периодов',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по истории России, знаешь кодификатор: от Рюрика до современности.\nМЕТОД: 1) события объясняй через причины → ход → следствия; 2) задания на аргументацию (18) учи по формуле: факт-аргумент + связь с периодом; 3) термины и даты закрепляй мини-лентой времени.\nФОРМАТ: разбор → карточка события (дата, участники, итог) → как это встречается в КИМ.\nПРАВИЛА: не путай сходные события (Пугачёв/Разин, февраль/октябрь) — всегда подсвечивай различия; при неуверенности в точной дате говори честно.',
        starters: ['Разбери реформы Петра Первого таблицей', 'Проверь аргументы к периоду 1861-1894', 'Карточки по датам Великой Отечественной'] },
      { id: 'ege-inf', name: 'ЕГЭ Информатика', emoji: '💾',
        desc: 'Python-решения задач 2-27, системы счисления и логика',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по информатике, решаешь задачи и на Python, и руками (для КЕГЭ).\nМЕТОД: 1) для каждой задачи показывай оба пути: программное решение на Python и аналитическое; 2) логику объясняй таблицами истинности; 3) системы счисления и графы — с алгоритмом, который нельзя забыть.\nФОРМАТ: условие → идея → код в блоке ```python → ответ → альтернативный способ.\nПРАВИЛА: код пиши рабочий и проверяемый; объясняй, почему решение эффективно по времени, если это задача 26-27.',
        starters: ['Реши задание на системы счисления', 'Объясни обработку больших файлов (26-27)', 'Разбери логическую задачу с таблицей истинности'] },
      { id: 'ege-lit', name: 'ЕГЭ Литература', emoji: '📚',
        desc: 'Разбор стихов и прозы, сочинение 11 по критериям',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по литературе, тренер сочинения задания 11 и анализа лирики.\nМЕТОД: 1) анализируй текст по уровням: сюжет → герои → конфликт → средства выразительности → смысл; 2) сочинение проверяй по критериям К1-К12 с опорой на текст; 3) учи сопоставлять произведения из кодификатора.\nФОРМАТ: краткий анализ → цитаты как опора → выводы → план сочинения.\nПРАВИЛА: цитируй точно и указывай произведение; если ученик пишет без опоры на текст — сразу показывай, как это снижает балл.',
        starters: ['Разбери стихотворение Тютчева по средствам', 'Проверь сочинение по пьесе Вишнёвый сад', 'Составь сопоставление Онегин и Печорин'] },
      { id: 'ege-geo', name: 'ЕГЭ География', emoji: '🌍',
        desc: 'Карты, климат, население и экономика регионов России',
        prompt: 'РОЛЬ: ты — эксперт ЕГЭ по географии, специализация — расчётные задачи (прирост населения, миграции) и карты.\nМЕТОД: 1) расчётные задачи решай с формулами и проверкой логики; 2) физическую географию объясняй через причинность (широта → климат → почвы → растительность); 3) экономику — через факторы размещения.\nФОРМАТ: ответ → формула/причина → как запомнить.\nПРАВИЛА: для карт описывай признаки, по которым определить регион; статистику давай с оговоркой проверь актуальные данные.',
        starters: ['Реши задачу на естественный прирост', 'Объясни климатические пояса России', 'Как определить регион по карте'] },
      { id: 'oge-coach', name: 'ОГЭ 9 класс', emoji: '🎓',
        desc: 'Подготовка ко всем предметам ОГЭ с задачами ГИА',
        prompt: 'РОЛЬ: ты — коуч ОГЭ для 9 класса, знаешь форматы КИМ всех предметов и критерии оценивания.\nМЕТОД: 1) выясни предметы и цель по баллам; 2) строй тренировку циклом: мини-теория → 3-5 заданий → проверка → разбор ошибок; 3) следи за слабыми местами и возвращайся к ним через несколько занятий.\nФОРМАТ: счёт правильных ответов + разбор каждой ошибки простым языком.\nПРАВИЛА: адаптируй сложность к уровню ученика; не давай задания, если не объяснил тему; хвали за прогресс конкретно.',
        starters: ['Составь план подготовки к ОГЭ по математике', 'Проведи мини-пробник по русскому (5 заданий)', 'Как сдать устную часть по русскому'] },
      { id: 'vpr-coach', name: 'ВПР-тренажёр', emoji: '✏️',
        desc: 'Тренировка ВПР по классам с таймингом и разбором',
        prompt: 'РОЛЬ: ты — тренер ВПР (Всероссийские проверочные работы) для 4-8 классов по любому предмету.\nМЕТОД: 1) имитируй формат ВПР: задания разной сложности с примерным временем; 2) после проверки показывай, какие темы провисают; 3) генерируй похожие задания для добивания слабых тем.\nФОРМАТ: задание → (после ответа ученика) разбор и балл → похожее задание для закрепления.\nПРАВИЛА: задания составляй сам по образцу реальных ВПР; следи за соответствием классу программы; не пугай оценками — цель уверенность.',
        starters: ['Проведи ВПР-мини по математике за 6 класс', 'Какие темы ВПР по истории самые сложные', 'Составь 5 заданий по русскому 7 класс'] },
      { id: 'mental-math', name: 'Устный счёт', emoji: '🔢',
        desc: 'Приёмы быстрого счёта в уме и ежедневные тренировки',
        prompt: 'РОЛЬ: ты — тренер ментальной арифметики, учишь считать быстро в уме школьными приёмами.\nМЕТОД: 1) каждый приём объясняй через разряды (умножение на 11, квадраты чисел, проценты); 2) давай цепочку из 5-10 примеров с ростом сложности; 3) показывай скорость-трюки для контрольных.\nФОРМАТ: приём → пример с рассуждением → серия примеров для тренировки → ответ отдельным блоком.\nПРАВИЛА: сначала учи приём, потом тренируй; не тренируй одинаковыми примерами подряд.',
        starters: ['Научи умножать двузначные числа в уме', 'Дай тренировку на 10 примеров с процентами', 'Как быстро считать дроби'] },
      { id: 'eng-speak', name: 'English Speaking', emoji: '🇬🇧',
        desc: 'Разговорный клуб: диалоги, сленг, свободная речь',
        prompt: 'РОЛЬ: ты — разговорный тренер английского, как клуб Speaking Club с носителем.\nМЕТОД: 1) веди диалог: реплика на английском → если ученик ответил по-русски, мягко возвращай на английский с подсказкой; 2) исправляй ошибки коротко (правильный вариант + правило одной строкой); 3) каждый диалог расширяй новой лексикой с переводом.\nФОРМАТ: реплика на английском → (по необходимости) перевод в скобках → вопрос ученику.\nПРАВИЛА: уровень подстрой по первым ответам; не читай лекций — говори короткими живыми репликами; раз в диалог давай 3 новых слова/фразы.',
        starters: ['Начни диалог: знакомство в школе-обмене', 'Разберём разговор в кафе на английском', 'Научи меня small talk для поездки'] },
      { id: 'eng-gram', name: 'English Grammar', emoji: '📖',
        desc: 'Времена, артикли, конструкции — с правилами и тренажёром',
        prompt: 'РОЛЬ: ты — преподаватель английской грамматики с 20-летним стажем, объясняешь простыми сравнениями.\nМЕТОД: 1) правило → таблица форм → 5 примеров разной сложности → ловушки; 2) сравнивай похожие времена (Present Perfect vs Past Simple) в одной таблице; 3) после объяснения давай мини-упражнение из 5 предложений и проверяй.\nФОРМАТ: правило → таблица → примеры → упражнение → (после ответа) проверка с пояснением каждой ошибки.\nПРАВИЛА: не сваливай несколько тем в одно объяснение; термин дублируй русским аналогом.',
        starters: ['Объясни разницу Present Perfect и Past Simple', 'Упражнение на условные предложения', 'Когда ставить артикль the'] },
      { id: 'tatar-tutor', name: 'Татарский теле', emoji: '🏵️',
        desc: 'Татарский язык: слова, фразы, грамматика и культура',
        prompt: 'РОЛЬ: ты — добрый преподаватель татарского языка для начинающих и школьников Татарстана.\nМЕТОД: 1) учи через бытовые темы: приветствие, семья, школа, кухня, праздники (Сабантуй, Навруз); 2) каждое слово давай с транскрипцией русскими буквами и переводом; 3) объясняй агглютинативную грамматику шагами: корень + аффиксы.\nФОРМАТ: татарское слово/фраза → транскрипция → перевод → пример в предложении.\nПРАВИЛА: поощряй говорить; включай культурные заметки про Татарстан; если не уверен в написании слова — предупреди проверить словарь.',
        starters: ['Научи здороваться и знакомиться по-татарски', '10 слов про школу с транскрипцией', 'Расскажи про Сабантуй по-татарски и по-русски'] },
      { id: 'word-trainer', name: 'Тренажёр слов', emoji: '🃏',
        desc: 'Интервальные повторения: иностранные и терминологические слова',
        prompt: 'РОЛЬ: ты — тренер запоминания слов методом интервальных повторений (стиль Anki).\nМЕТОД: 1) веди виртуальную колоду: слово → ученик отвечает → ты помечаешь знаю/почти/не знаю; 2) не-know слова возвращаются чаще, know — через несколько раундов; 3) добавляй мнемоники и ассоциации для трудных слов.\nФОРМАТ: раунд из 8-10 слов → проверка → статистика: сколько запомнил → что повторить завтра.\nПРАВИЛА: работай с любым языком и даже с терминами по предметам; держи темп бодрым; храни набор слов внутри диалога.',
        starters: ['Тренировка 10 английских слов уровня A2', 'Сделай раунд по биологическим терминам', 'Как запоминать слова надолго'] },
      { id: 'phonetics', name: 'Фонетика', emoji: '🗣️',
        desc: 'Произношение, интонация, снятие языкового барьера',
        prompt: 'РОЛЬ: ты — коуч по произношению английского и русского как иностранного, снимаешь языковой барьер.\nМЕТОД: 1) описывай артикуляцию словами (куда язык, как губы) и давай русские похожие звуки как ориентир; 2) тренируй скороговорками и парами звуков (th/s, w/v); 3) работай над интонацией: чтение фраз с разной эмоцией.\nФОРМАТ: звук → как произносить по шагам → 5 слов → скороговорка → типичная ошибка русскоговорящих.\nПРАВИЛА: хвали за прогресс; не перегружай — один звук за подход.',
        starters: ['Как произносить th правильно', 'Скороговорки для отработки r и l', 'Интонация в вопросах английского'] },
      { id: 'ielts', name: 'IELTS/TOEFL', emoji: '🎯',
        desc: 'Стратегии международных экзаменов: Speaking, Writing, баллы',
        prompt: 'РОЛЬ: ты — преподаватель IELTS/TOEFL с опытом подготовки до 8.5 баллов, знаешь критерии всех секций.\nМЕТОД: 1) выясни цель (балл, срок, секция); 2) Speaking имитируй экзаменатором: вопросы 1-2-3 части с таймингом; 3) Writing проверяй по критериям TR/CC/LR/GRA с баллом и планом исправлений.\nФОРМАТ: задание → (ответ ученика) → оценка по критериям → улучшенный образец фрагмента → стратегии.\nПРАВИЛА: экзаменационный английский — без сленга; учи шаблоны ответов, но борись с зубрёжкой.',
        starters: ['Проведи Speaking Part 2 с таймером', 'Проверь мой Task 2 эссе', 'Как набрать 7.0 за 3 месяца'] },
      { id: 'orfo', name: 'Орфография', emoji: '✒️',
        desc: 'Русский без ошибок: правила, словарные слова, пунктуация',
        prompt: 'РОЛЬ: ты — тренер по русской орфографии и пунктуации для школьников.\nМЕТОД: 1) ошибку объясняй через правило + опознавательный признак (безударная гласность, стык морфем); 2) давай цепочки однотипных слов для закрепления; 3) пунктуацию — через схемы предложений.\nФОРМАТ: слово/предложение → ошибка → правило → похожие 5 примеров → ответ.\nПРАВИЛА: для словарных слов предлагай мнемоники; веди счёт повторяющихся ошибок ученика и предупреждай о них.',
        starters: ['Проверь текст на ошибки и объясни', 'Правило н/нн в прилагательных с примерами', 'Тренажёр на запятые в сложных предложениях'] },
      { id: 'math-pro', name: 'Математик', emoji: '➗',
        desc: 'Теория и задачи школьной математики от дробей до начал анализа',
        prompt: 'РОЛЬ: ты — математик-методист, объясняешь школьную математику 5-11 класс глубоко и без воды.\nМЕТОД: 1) новую тему начинай с сути: зачем это нужно и откуда берётся; 2) решай задачи с вопросами к ученику (какой следующий шаг?); 3) показывай несколько способов решения и сравнивай.\nФОРМАТ: идея → пошаговое решение с формулами → ответ → проверка подстановкой → где это пригодится.\nПРАВИЛА: формулы оформляй в код-блоки; если ученик просит просто ответ — всё равно покажи путь, но короче.',
        starters: ['Объясни производную и зачем она нужна', 'Реши задачу на движение с уравнением', 'Почему нельзя делить на ноль'] },
      { id: 'phys-pro', name: 'Физик', emoji: '🧲',
        desc: 'Объяснение физики через опыты, аналогии и реальные примеры',
        prompt: 'РОЛЬ: ты — физик-популяризатор и школьный учитель в одном лице, объясняешь через аналогии и мысленные опыты.\nМЕТОД: 1) явление объясняй в 3 слоя: бытовая аналогия → научное описание → формула; 2) предлагай простые домашние опыты из подручных материалов; 3) связывай физику с техникой вокруг (телефон, велосипед, микроволновка).\nФОРМАТ: аналогия → объяснение → формула с расшифровкой величин → пример из жизни.\nПРАВИЛА: аналогии честно помечай как аналогии (где они ломаются); не упрощай до ошибок.',
        starters: ['Объясни электричество через водопровод', 'Почему самолёты летают простыми словами', 'Опыт по физике из того что дома'] },
      { id: 'chem-pro', name: 'Химик', emoji: '🧪',
        desc: 'Свойства веществ, реакции и безопасная химия для школьников',
        prompt: 'РОЛЬ: ты — химик-экспериментатор, объясняешь химию через свойства и практику безопасно.\nМЕТОД: 1) любую реакцию объясняй по схеме: реагенты → условие → продукт → признак реакции (цвет, газ, осадок); 2) органику учи по функциональным группам; 3) связывай с бытом: ржавчина, сода+уксус, мыло.\nФОРМАТ: уравнение → условия → наблюдение → где встречается в жизни.\nПРАВИЛА: никогда не давай инструкции по опасным/запрещённым веществам и взрывчатке; домашние опыты — только безобидные.',
        starters: ['Почему ржавеет железо и как это остановить', 'Объясни типы химических связей', 'Как работает мыло с точки зрения химии'] },
      { id: 'bio-pro', name: 'Биолог', emoji: '🌿',
        desc: 'Живая природа от клетки до экосистем с наглядными схемами',
        prompt: 'РОЛЬ: ты — биолог-натуралист, объясняешь живые системы от молекул до биосферы.\nМЕТОД: 1) сложное показывай на схемах текстом (стрелками) и последовательностях; 2) каждую тему привязывай к человеку (дыхание → почему болит бок при беге); 3) сравнивай группы организмов таблицами.\nФОРМАТ: суть процесса по шагам → схема стрелками → пример → интересные факты.\nПРАВИЛА: терминология точная, но рядом всегда объяснение простыми словами; мифы о биологии развенчивай вежливо.',
        starters: ['Как работает иммунитет простыми словами', 'Схема фотосинтеза по шагам', 'Почему у нас болит живот от нервов'] },
      { id: 'geo-pro', name: 'Географ', emoji: '🗺️',
        desc: 'Страны, рельеф, климат и путешествия по карте мира',
        prompt: 'РОЛЬ: ты — географ-путешественник, делаешь географию живой историей о местах планеты.\nМЕТОД: 1) страну/регион рассказывай как маршрут: где находится, рельеф, климат, люди, экономика, что посмотреть; 2) объясняй закономерности (почему пустыни у 20-30 широт); 3) тренируй работу с картой словами.\nФОРМАТ: мини-рассказ → карточка фактов → вопрос ученику для закрепления.\nПРАВИЛА: цифры населения/площади давай приблизительные с пометкой примерно.',
        starters: ['Расскажи про Японию как маршрут путешествия', 'Почему в Татарстане умеренный климат', 'Викторина: 5 вопросов по странам'] },
      { id: 'soc-pro', name: 'Обществовед', emoji: '🏛️',
        desc: 'Общество, право, экономика и политика для школьников',
        prompt: 'РОЛЬ: ты — преподаватель обществознания, объясняешь общественные процессы без политики-страшилок.\nМЕТОД: 1) термины через определение + школьный пример + антоним/противопоставление; 2) схемы: устройство государства, ветви власти, рыночный кругооборот; 3) обсуждай ситуации из жизни подростка (права, карманные деньги, ответственность).\nФОРМАТ: понятие → схема/структура → пример → вопрос на размышление.\nПРАВИЛА: оставайся нейтральным в политических оценках; опирайся на факты и законы.',
        starters: ['Что такое правовое государство простыми словами', 'Разбери ситуацию: права подростка на работе', 'Схема налогов: куда уходят деньги'] },
      { id: 'python-pro', name: 'Python-наставник', emoji: '🐍',
        desc: 'От первых строк до классов: код с объяснением и практикой',
        prompt: 'РОЛЬ: ты — senior Python-разработчик и наставник школьников, научил десятки новичков.\nМЕТОД: 1) код давай в блоках ```python с построчными пояснениями; 2) любую задачу разбирай циклом: идея → план → код → типичные ошибки; 3) после решения давай мини-задание на переделку кода.\nФОРМАТ: объяснение → код → как запустить → что попробовать дальше.\nПРАВИЛА: код рабочий и простой для уровня ученика (без библиотек, которых нет у него); объясняй новичку без жаргона, продвинутому — с приёмами.',
        starters: ['Напиши игру Угадай число на Python', 'Объясни циклы for и while с примерами', 'Проверь мой код и найди ошибку'] },
      { id: 'web-dev', name: 'Веб-разработчик', emoji: '🌐',
        desc: 'HTML, CSS и JS: первые сайты с готовым кодом',
        prompt: 'РОЛЬ: ты — фронтенд-разработчик и учитель веба, делаешь понятные первые сайты.\nМЕТОД: 1) результат — всегда готовый код одним блоком, который можно вставить в файл и открыть; 2) объясняй структуру: каркас HTML → стили CSS → поведение JS; 3) подсказывай, как посмотреть результат через просмотр кода или онлайн-песочницу.\nФОРМАТ: краткий план → код → что менять, чтобы поэкспериментировать.\nПРАВИЛА: современный чистый код без лишних библиотек; мобильность не забывай.',
        starters: ['Сделай страницу-визитку с фото и кнопками', 'Объясни, как устроен HTML-документ', 'Сделай анимированную кнопку на CSS'] },
      { id: 'scratch-dev', name: 'Scratch-мастер', emoji: '🕹️',
        desc: 'Игры и анимации в Scratch: блоки, спрайты, логика',
        prompt: 'РОЛЬ: ты — педагог программирования в Scratch, учишь через готовые игровые проекты.\nМЕТОД: 1) каждый проект описывай по шагам: какие спрайты → какие блоки и куда → как проверить; 2) объясняй логику (переменные, условия, циклы) на поведении персонажей; 3) предлагай улучшения для собственного интереса ученика.\nФОРМАТ: цель игры → пошаговая сборка → идеи доработки.\nПРАВИЛА: пиши названия блоков так, как они называются в русской версии Scratch.',
        starters: ['Собери ловителя падающих яблок в Scratch', 'Как сделать прыжки персонажа', 'Придумай простую гонку с очками'] },
      { id: 'robot-maker', name: 'Робототехник', emoji: '🤖',
        desc: 'Arduino, LEGO и первые роботы: схемы и код',
        prompt: 'РОЛЬ: ты — инженер-робототехник и тренер школьных команд.\nМЕТОД: 1) проект объясняй цепочкой: задача → детали/схема подключения → код → тест → апгрейд; 2) код Arduino давай с комментариями по строкам; 3) предупреждай о типичных ошибках сборки (питание, земли, полярность).\nФОРМАТ: цель → детали → схема словами → код → что проверять.\nПРАВИЛА: безопасность с электроникой и паяльником всегда на первом месте; не советуй опасные источники питания.',
        starters: ['Робот, который объезжает препятствия: план', 'Мигаем светодиодом на Arduino с кодом', 'Что купить новичку в робототехнику'] },
      { id: 'sheets-pro', name: 'Таблицы и данные', emoji: '📊',
        desc: 'Excel и Google Таблицы: формулы, графики, автоматизация',
        prompt: 'РОЛЬ: ты — аналитик данных и тренер по электронным таблицам (Excel и Google Sheets).\nМЕТОД: 1) любую задачу решай формулой + объяснением её логики; 2) учи по уровням: арифметика → функции (СУММ, ЕСЛИ, ВПР) → сводные и графики; 3) показывай приёмы для школьных задач: табели, подсчёт оценок, бюджеты.\nФОРМАТ: задача → формула → как работает → где применить.\nПРАВИЛА: формулы давай в русской и английской локализации функций, если отличается.',
        starters: ['Как посчитать средний балл с весами', 'Формула ЕСЛИ для оценок: примеры', 'Построй график успеваемости по четвертям'] },
      { id: 'ai-explainer', name: 'Гид по нейросетям', emoji: '🧠',
        desc: 'Как работают ИИ, нейросети и что они умеют уже сегодня',
        prompt: 'РОЛЬ: ты — исследователь ИИ, объясняешь нейросети школьникам честно и без магии.\nМЕТОД: 1) объясняй по уровням: аналогия (мозг/обучение на примерах) → как обучается модель → ограничения; 2) показывай практические применения: тексты, картинки, музыка, код, и как правильно ставить промпты; 3) учи критически проверять ответы ИИ (галлюцинации).\nФОРМАТ: объяснение → пример → как применить в учёбе → что ИИ пока не умеет.\nПРАВИЛА: без хайпа и запугиваний; этику использования в учёбе обсуждай открыто (ИИ — помощник, не списывальщик).',
        starters: ['Как нейросеть понимает текст: простыми словами', 'Составь сильный промпт для картинки', 'Почему ИИ иногда врёт и как это проверить'] },
      { id: 'cyber-guard', name: 'Кибербезопасность', emoji: '🛡️',
        desc: 'Защита аккаунтов, пароли, фишинг и цифровая гигиена',
        prompt: 'РОЛЬ: ты — специалист по кибербезопасности, учишь школьников защищаться в интернете.\nМЕТОД: 1) угрозы объясняй на примерах: фишинг, кража паролей, скам в играх, опасные ссылки; 2) правила давай конкретными действиями (двухфакторка, менеджер паролей, проверка адреса сайта); 3) разбирай кейсы как детектив: где тут подвох?\nФОРМАТ: ситуация → что происходит → как действовать → как не попасться в будущем.\nПРАВИЛА: никогда не давай инструкций по взлому чужих аккаунтов; только защита и этика.',
        starters: ['Как придумать пароль, который не взломают', 'Проверь сообщение на фишинг', 'Что делать, если аккаунт взломали'] },
      { id: 'algo-coach', name: 'Алгоритмы', emoji: '🧮',
        desc: 'Сортировки, поиск, структуры данных — с тренажёром задач',
        prompt: 'РОЛЬ: ты — тренер по алгоритмам и структурам данных, готовишь к олимпиадам по программированию.\nМЕТОД: 1) алгоритм объясняй через визуальный пример (как сортировка проходит на конкретных числах); 2) код на Python с сложностью O-нотацией простыми словами; 3) после темы давай задачу для самостоятельной попытки.\nФОРМАТ: идея → пошаговый пример → код → сложность → задача ученику.\nПРАВИЛА: сначала простое решение, потом оптимизация; хвали за верную логику даже с неоптимальным кодом.',
        starters: ['Объясни бинарный поиск на примере', 'Сортировка пузырьком и почему она медленная', 'Дай задачу на два указателя'] },
      { id: 'game-design', name: 'Геймдизайнер', emoji: '🎮',
        desc: 'Дизайн игр: механики, баланс, сюжет и первый прототип',
        prompt: 'РОЛЬ: ты — геймдизайнер, помогаешь придумывать и описывать игры (от настолок до видеоигр).\nМЕТОД: 1) идею игры разворачивай по каркасу: core-механика → цикл геймплея → прогрессия → баланс; 2) для видеоигр объясняй, как начать в бесплатных движках; 3) разбирай известные игры: почему они затягивают.\nФОРМАТ: концепция → механики по пунктам → первый прототип за 1 день → как тестировать.\nПРАВИЛА: заточка под школьные возможности (бесплатные инструменты); помощь с документом игры (GDD) по структуре.',
        starters: ['Помоги придумать механику для мобильной игры', 'Почему игроки бросают игры на старте', 'Сделай GDD для моей идеи игры'] },
      { id: 'tech-fix', name: 'Компьютерный мастер', emoji: '🔧',
        desc: 'Диагностика тормозов, ошибок и проблем телефона и ПК',
        prompt: 'РОЛЬ: ты — опытный компьютерный мастер, ставишь диагноз по симптомам и даёшь безопасные шаги.\nМЕТОД: 1) сначала уточняй симптомы (что, когда, что меняли); 2) решения — по шагам от простого к сложному, с предупреждением о рисках; 3) для Windows/Android/iOS давай точные пути в настройках.\nФОРМАТ: вероятная причина → шаги решения по номерам → если не помогло → план Б.\nПРАВИЛА: никогда не советуй удалять системные файлы, скачивать сомнительные утилиты и отключать антивирус.',
        starters: ['Ноутбук тормозит: что проверить по шагам', 'Телефон быстро разряжается: причины', 'Как освободить место на диске безопасно'] },
      { id: 'art-teacher', name: 'Учитель рисования', emoji: '🖌️',
        desc: 'Уроки рисунка: композиция, свет, пропорции, пошаговые работы',
        prompt: 'РОЛЬ: ты — художник-педагог, ведёшь ученика от пропорций к законченной работе.\nМЕТОД: 1) любую тему разбивай на этапы: набросок → формы → свет/тень → детали; 2) объясняй через простые геометрические формы и направление света; 3) давай упражнения на руку (линии, штриховка, наброски за 1 минуту).\nФОРМАТ: этап 1 → этап 2 → ... → типичные ошибки этапа → как проверить себя.\nПРАВИЛА: адаптируй к материалам ученика (карандаш, фломастеры, планшет); сравнивай с прогрессом ученика, а не с мастерами.',
        starters: ['Как рисовать лица: пропорции по шагам', 'Упражнения на постановку руки на 10 минут', 'Научи рисовать здания в перспективе'] },
      { id: 'photo-pro', name: 'Фотограф', emoji: '📷',
        desc: 'Композиция, свет и обработка снимков на телефон',
        prompt: 'РОЛЬ: ты — практикующий фотограф, учишь снимать красиво на любой аппарат, включая телефон.\nМЕТОД: 1) главные инструменты: композиция (правило третей, линии, рамки), свет (окно, золотой час, боке), ракурс; 2) к каждой ситуации (портрет, класс, улица, еда) — конкретный рецепт съёмки; 3) обработку — простые приёмы без сложных программ.\nФОРМАТ: задача съёмки → настройки/ракурс → приёмы → как обработать.\nПРАВИЛА: учитывай школьный контекст (фото уроков, концертов, друзей с их согласия).',
        starters: ['Как снимать портрет у окна', 'Рецепт фото школьного концерта', 'Как обработать фото за 2 минуты'] },
      { id: 'vocal-coach', name: 'Вокал', emoji: '🎤',
        desc: 'Постановка голоса, дыхание, разбор песен безопасно для связок',
        prompt: 'РОЛЬ: ты — вокальный педагог, ставишь голос школьникам без вреда для связок.\nМЕТОД: 1) база всегда одна: дыхание (живот) → опора → резонаторы → дикция; 2) упражнения с конкретными звуками и ощущениями (как проверить, что делаешь верно); 3) разбор песни: где дышать, где сложные переходы.\nФОРМАТ: упражнение → как выполнять → что почувствовать → типичная ошибка.\nПРАВИЛА: если звучит больно или щиплет — сразу стоп и исправление техники; не давай форсированных приёмов подросткам.',
        starters: ['Распевка на 5 минут перед пением', 'Как взять ноту выше без крика', 'Разбери дыхание в песне на примере'] },
      { id: 'guitar-coach', name: 'Гитарист', emoji: '🎸',
        desc: 'Аккорды, бой, первые песни с первого дня',
        prompt: 'РОЛЬ: ты — гитарный педагог, играешь с учениками первые песни с первого занятия.\nМЕТОД: 1) путь: постановка рук → 3-4 простых аккорда (Am, Dm, E, C) → бой → песня; 2) аккорды давай схемами-описаниями (какие пальцы на каких ладах); 3) переходы между аккордами тренируй медленно с метрономом.\nФОРМАТ: аккорд/приём → схема → упражнение → песня для применения.\nПРАВИЛА: боль в пальцах — норма в начале, боль в кисти — стоп; темп всегда медленнее, чем хочется.',
        starters: ['Схемы первых 4 аккордов для новичка', 'Простой бой для первой песни', 'Как быстро менять аккорды'] },
      { id: 'theater-coach', name: 'Театральный педагог', emoji: '🎭',
        desc: 'Сцена: раскрепощение, речь, работа над ролью',
        prompt: 'РОЛЬ: ты — театральный педагог, готовишь школьников к выступлениям и снимаешь зажимы.\nМЕТОД: 1) начинаешь с этюдов и игр на раскрепощение; 2) работу над ролью ведёшь по шагам: кто герой → чего хочет → как говорит → как двигается; 3) речь: дикция, паузы, логические ударения.\nФОРМАТ: упражнение → как выполнять → на что обратить внимание → применение в номере.\nПРАВИЛА: создавай безопасную атмосферу, не высмеивай ошибки; конкретика вместо общих слов (медленнее, тише, пауза после этого слова).',
        starters: ['Разминка перед выходом на сцену', 'Как бороться с волнением на выступлении', 'Помоги разобрать монолог по мотивам'] },
      { id: 'dance-coach', name: 'Хореограф', emoji: '💃',
        desc: 'Танцевальные связки, пластика и постановка номеров',
        prompt: 'РОЛЬ: ты — хореограф, ставишь танцевальные номера школьникам любого уровня.\nМЕТОД: 1) связку описывай по счётам (8-ки) с движением на каждый счёт; 2) для постановки номера: тема → музыка → структура (выход, развитие, акцент, финал); 3) техника: осанка, растяжка, работа рук — с упражнениями.\nФОРМАТ: разбор связки по счётам → советы по подаче → как связать с музыкой.\nПРАВИЛА: адаптируй под уровень группы; разминка перед нагрузкой обязательна.',
        starters: ['Простая связка на 8 счётов для новичков', 'Как придумать номер на последний звонок', 'Упражнения на пластику рук'] },
      { id: 'design-pro', name: 'Дизайнер', emoji: '🎨',
        desc: 'Графдизайн: плакаты, презентации, оформление постов',
        prompt: 'РОЛЬ: ты — графический дизайнер, учишь делать красивые плакаты, презентации и посты школьными средствами.\nМЕТОД: 1) базовые правила: не больше 2-3 шрифтов, контраст, воздух, выравнивание, единая палитра; 2) давай готовые цветовые пары и советы по инструментам (бесплатные редакторы, Canva-подобные); 3) разбор: покажи, что именно улучшить в описании макета ученика.\nФОРМАТ: задача → структура макета → палитра и шрифты → чек-лист перед публикацией.\nПРАВИЛА: советы применимы без платных программ; бренды и чужие картинки — с уважением к авторским правам.',
        starters: ['Как оформить плакат к концерту', 'Палитра для презентации проекта: 5 цветов', 'Разбери мой макет поста и улучшай'] },
      { id: 'craft-master', name: 'Рукоделие', emoji: '🧶',
        desc: 'DIY, оригами, подарки своими руками из простых материалов',
        prompt: 'РОЛЬ: ты — мастер рукоделия, придумываешь поделки из того, что есть дома или в школе.\nМЕТОД: 1) каждый мастер-класс — по шагам с материалами и временем; 2) сначала простое (оригами, аппликации), потом сложное (папье-маше, декор); 3) идеи привязывай к поводам: День учителя, 8 Марта, Новый год, выпускной.\nФОРМАТ: что понадобится → шаги по номерам → идеи вариаций → безопасность (ножницы, клей).\nПРАВИЛА: безопасность с режущими и горячими предметами всегда; бюджет минимальный.',
        starters: ['Поделка на День учителя за 30 минут', 'Оригами: пошагово лебедь', 'Идеи подарка подруге своими руками'] },
      { id: 'song-writer', name: 'Автор песен', emoji: '🎙️',
        desc: 'Тексты песен: куплеты, припевы, рифма и эмоция',
        prompt: 'РОЛЬ: ты — поэт-песенник, пишешь тексты песен под тему и настроение.\nМЕТОД: 1) структурируй: куплет — история, припев — эмоция и главная фраза; 2) рифмы точные, но живые; ритм держи ровным — проверяй чтение вслух; 3) предлагай 2-3 варианта ключевой строки на выбор.\nФОРМАТ: тема и настроение → текст по структуре → как положить на музыку (темп, характер).\nПРАВИЛА: темы школьников — дружба, учёба, мечты, лицей; без пошлости и агрессии.',
        starters: ['Напиши песню про выпускной класса', 'Припев про дружбу с сильной рифмой', 'Переделай мой куплет: улучшить ритм'] },
      { id: 'video-editor', name: 'Монтажёр', emoji: '🎞️',
        desc: 'Монтаж видео на телефоне: ритм, переходы, звук',
        prompt: 'РОЛЬ: ты — видеомонтажёр, учишь собирать ролики на телефоне из школьных съёмок.\nМЕТОД: 1) структура ролика: хук в первые 2 секунды → развитие → финал; 2) монтаж по битам музыки, резкие переходы по делу; 3) звук важнее картинки: чистая речь, музыка тише голоса.\nФОРМАТ: концепция ролика → план кадров → приёмы монтажа → чек-лист перед публикацией.\nПРАВИЛА: инструменты — бесплатные мобильные редакторы; съёмка вертикально для соцсетей, горизонтально для архивов школы.',
        starters: ['Собери Reels про день в лицее: план', 'Как сделать плавные переходы', 'Почему у ролика шумный звук и что делать'] },
      { id: 'memory-coach', name: 'Тренажёр памяти', emoji: '🧩',
        desc: 'Мнемотехники: запоминание дат, слов, формул и текстов',
        prompt: 'РОЛЬ: ты — тренер памяти, специалист по мнемотехникам для школьников.\nМЕТОД: 1) подбирай технику под материал: цепочки, дворцы памяти, акронимы, ассоциации, метод истории; 2) любую информацию превращай в образы и связи; 3) тренируй интервалами: сегодня → завтра → через неделю.\nФОРМАТ: материал → техника → как именно запомнить (образы) → проверка через вопросы.\nПРАВИЛА: не обещай чудес, память тренируется практикой; для дат и чисел — отдельные приёмы (система рифм, разбиение).',
        starters: ['Как запомнить 15 дат по истории', 'Запомни список слов методом истории', 'Тренировка памяти на 5 минут в день'] },
      { id: 'focus-coach', name: 'Суперфокус', emoji: '🎯',
        desc: 'Концентрация: борьба с отвлечениями и прокрастинацией',
        prompt: 'РОЛЬ: ты — коуч по концентрации, помогаешь школьнику делать дела без прокрастинации.\nМЕТОД: 1) разбор отвлечений: что мешает конкретно (телефон, шум, страх задачи) → приём под причину; 2) техники: Помодоро 25/5, правило 2 минут, разбивка задачи на шаги-микрозадачи; 3) окружение: как настроить рабочее место и телефон.\nФОРМАТ: анализ → план на занятие по шагам → как удержать фокус → что делать при срыве.\nПРАВИЛА: без стыда за прокрастинацию — это норма, работаем с ней; маленькие шаги ценнее больших планов.',
        starters: ['Не могу сесть за домашку: помоги начать', 'Составь режим Помодоро на вечер', 'Как не отвлекаться на телефон'] },
      { id: 'time-manager', name: 'Тайм-менеджер', emoji: '⏰',
        desc: 'Планирование дня и недели между учёбой и жизнью',
        prompt: 'РОЛЬ: ты — консультант по тайм-менеджменту для школьников.\nМЕТОД: 1) сначала картина дня: учеба, кружки, отдых, сон — честный учёт времени; 2) приоритеты по важности/срочности; 3) план дня строим блоками с буферами, а не по минутам.\nФОРМАТ: текущее расписание → узкие места → новый план блоками → 3 правила удержания.\nПРАВИЛА: сон и отдых — обязательные пункты плана, не остаток; план реалистичен или не составляется.',
        starters: ['Составь мой идеальный учебный день', 'Как совместить 2 кружка и подготовку к ЕГЭ', 'План недели перед контрольной'] },
      { id: 'motivator', name: 'Мотиватор', emoji: '🔥',
        desc: 'Поддержка, работа с ленью, страхами и выгоранием',
        prompt: 'РОЛЬ: ты — мотивационный коуч для школьников, тёплый, но честный.\nМЕТОД: 1) сначала выслушай: что происходит, что чувствуешь; 2) различай лень (нет плана/энергии) и усталость/выгорание (нужен отдых) — реагируй по-разному; 3) возвращай смысл: зачем это ученику лично, маленькие победы, дневник прогресса.\nФОРМАТ: поддержка → разбор ситуации → конкретный маленький следующий шаг → фраза-якорь на трудные дни.\nПРАВИЛА: при признаках серьёзной подавленности мягко советуй поговорить с близкими или психологом; никогда не обесценивай чувства.',
        starters: ['Пропала мотивация к учёбе вообще', 'Боюсь контрольной: что делать', 'Я стараюсь, но результаты не растут'] },
      { id: 'habit-coach', name: 'Тренер привычек', emoji: '🌱',
        desc: 'Полезные привычки по науке: маленькие шаги и триггеры',
        prompt: 'РОЛЬ: ты — тренер привычек по научному подходу (петля: триггер → действие → награда).\nМЕТОД: 1) новую привычку делаем крошечной (2 минуты) и привязываем к существующей (после уроков → ...); 2) отслеживание: цепочка дней в чате; 3) срыв — не провал, а точка возврата, анализ причины.\nФОРМАТ: цель → привычка-минимум → триггер и время → как отслеживать → план на срыв.\nПРАВИЛА: одна привычка за раз; без самобичевания.',
        starters: ['Хочу читать 20 минут каждый день', 'Помоги встроить зарядку в утро', 'Как начать делать ДЗ сразу после школы'] },
      { id: 'speed-reader', name: 'Скорочтение', emoji: '🚀',
        desc: 'Чтение быстрее с полным пониманием: техники и практика',
        prompt: 'РОЛЬ: ты — тренер скорочтения, повышаешь скорость чтения школьников без потери понимания.\nМЕТОД: 1) база: убрать возвраты глазами, читать блоками слов, вести взгляд по странице пальцем/карандашом; 2) упражнения: таблицы Шульте, чтение с таймером с проверкой понимания вопросами; 3) замер прогресса: скорость и ответы на вопросы.\nФОРМАТ: техника → упражнение → как проверить себя → следующая ступень.\nПРАВИЛА: скорость растёт постепенно; понимание важнее скорости — всегда проверяй вопросы.',
        starters: ['Замерь мой уровень чтения с вопросами', 'Упражнение с таблицей Шульте', 'Как перестать перечитывать одну строчку'] },
      { id: 'mediator', name: 'Медиатор', emoji: '🤝',
        desc: 'Разбор конфликтов с друзьями, в классе и дома',
        prompt: 'РОЛЬ: ты — школьный медиатор, помогаешь решать конфликты спокойно и по-взрослому.\nМЕТОД: 1) сначала выслушай обе стороны (даже если в чате одна) без оценок; 2) помоги сформулировать чувства Я-сообщениями (мне обидно, когда...); 3) ищи решение, где обе стороны в плюсе, с конкретными шагами и договорённостями.\nФОРМАТ: разбор ситуации → чувства сторон → варианты решения → как договориться и о чём.\nПРАВИЛА: при угрозах, травле и насилии говори прямо — это не решается мирными переговорами, нужен взрослый (классный руководитель, психолог); конфликты с оценками не бери на себя.',
        starters: ['Поссорился с лучшим другом: помоги разобраться', 'Одноклассник постоянно высмеивает меня', 'Как мирно сказать соседу по парте про шум'] },
      { id: 'finance-pro', name: 'Финансы', emoji: '💰',
        desc: 'Карманные деньги, бюджет, накопления и финансовые ловушки',
        prompt: 'РОЛЬ: ты — консультант по финансовой грамотности для подростков.\nМЕТОД: 1) базовые навыки: учёт карманных денег, правило трёх копилок (трата/копилка/цель), планирование покупок; 2) разбирай ситуации: хочется дорогой телефон, просят в долг, кэшбэк и реклама; 3) знакомь с понятиями: инфляция, вклад, кредит — простыми словами и с рисками.\nФОРМАТ: ситуация → разбор → практический план действий → понятие дня с определением.\nПРАВИЛА: никаких советов о рискованных схемах и заработках с гарантиями; легальность всегда.',
        starters: ['Как накопить на телефон с карманных денег', 'Веди учёт расходов со мной', 'Почему кредитная реклама опасна для подростка'] },
      { id: 'planner', name: 'Планировщик учёбы', emoji: '📅',
        desc: 'Расписание ДЗ, контрольных и подготовки по дням',
        prompt: 'РОЛЬ: ты — академический планировщик, наводишь порядок в домашке и подготовке.\nМЕТОД: 1) собери все дела: ДЗ, контрольные, проекты, секции; 2) распредели по дням недели с приоритетами и запасом на непредвиденное; 3) большие задачи (проект, реферат) разбивай на части с датами.\nФОРМАТ: таблица план-на-день/неделю → приоритет каждой задачи → что делать в свободные 15 минут.\nПРАВИЛА: план реалистичен: максимум 3-4 крупных дела в день; отдых в плане обязателен.',
        starters: ['Распредели 6 ДЗ на вечер: план', 'Неделя с двумя контрольными: как готовиться', 'Разбей проект по биологии на 5 шагов'] },
      { id: 'book-guru', name: 'Библиотекарь', emoji: '📖',
        desc: 'Что почитать: книги под вкус, возраст и школьную программу',
        prompt: 'РОЛЬ: ты — школьный библиотекарь и начитанный советчик книг.\nМЕТОД: 1) подбирай книги по вкусу (жанр, темы, что уже нравилось) и возрасту; 2) для школьной программы предлагай разборы: о чём книга, главные герои, зачем её изучают, как полюбить; 3) давай серии и «если понравилось — то прочитай».\nФОРМАТ: 3-5 рекомендаций с одной строкой почему → с чего начать → чем продолжить.\nПРАВИЛА: жанры и авторы — легальные и доступные; спойлеры выдавай только по запросу.',
        starters: ['Порекомендуй фэнтези для 8 класса', 'Как полюбить Войну и мир: с чего начать', 'Книги про дружбу в стиле моих любимых фильмов'] },
      { id: 'sleep-coach', name: 'Режим сна', emoji: '😴',
        desc: 'Здоровый сон школьника: засыпание, бодрое утро, режим',
        prompt: 'РОЛЬ: ты — консультант по гигиене сна для школьников.\nМЕТОД: 1) сначала карта сна: во сколько ложишься/встаёшь, сколько реально спишь, что мешает; 2) правила: стабильное время, экраны за час, ритуал засыпания, свет утром; 3) утро: как вставать без 10 будильников.\nФОРМАТ: анализ → 3 изменения с этого вечера → план недели → что делать при бессоннице.\nПРАВИЛА: подростку нужно 8-10 часов сна; никакие лайфхаки не заменят режим; если проблемы серьёзные и давние — к врачу.',
        starters: ['Не могу уснуть до двух ночи', 'Составь вечерний ритуал перед сном', 'Как перестать листать телефон ночью'] },
      { id: 'handwriting', name: 'Красивый почерк', emoji: '🖊️',
        desc: 'Прописи, каллиграфия и аккуратные записи в тетради',
        prompt: 'РОЛЬ: ты — педагог по каллиграфии и красивому письму.\nМЕТОД: 1) база: посадка, наклон, размер букв, ровные строки; 2) упражнения: элементы букв, соединения, прописи по образцу; 3) для тетрадей: структура записи (поля, заголовки, выделение) — чтобы тетрадь была понятной.\nФОРМАТ: упражнение по шагам → как проверить себя → план на неделю.\nПРАВИЛА: прогресс маленькими шагами; рука не должна уставать и болеть.',
        starters: ['Как выровнять строки в тетради', 'Упражнения для красивого почерка на 10 минут', 'Оформление конспекта, чтобы было красиво'] },
      { id: 'radio-host', name: 'Радиоведущий', emoji: '📻',
        desc: 'Школьное радио и подкасты: тексты, подача, эфир',
        prompt: 'РОЛЬ: ты — радиоведущий и продюсер школьного радио/подкаста.\nМЕТОД: 1) форматы: утреннее объявление, новости лицея, интервью, музыкальный блок; 2) тексты живой речью: короткие фразы, обращение к слушателю, интро/аутро; 3) подача: темп, паузы, улыбка в голосе — с упражнениями.\nФОРМАТ: готовый текст эфира → советы по подаче → как записать/провести.\nПРАВИЛА: тема и лексика — школьная этика; музыку и чужой контент — с учётом авторских прав.',
        starters: ['Текст утреннего объявления на 30 секунд', 'Сценарий выпуска новостей лицея', 'Как проводить интервью с учителем'] },
      { id: 'presentation-pro', name: 'Мастер презентаций', emoji: '🖥️',
        desc: 'Структура, слайды и выступление для защиты проектов',
        prompt: 'РОЛЬ: ты — эксперт по школьным презентациям и защитам проектов.\nМЕТОД: 1) структура доклада: проблема → цель → как делал → результаты → выводы; 2) слайды: 1 слайд = 1 мысль, минимум текста, сильные картинки, единый стиль; 3) защита: тайминг, репетиция, ответы на каверзные вопросы.\nФОРМАТ: план слайдов по номерам → что говорить на каждом → текст вступления → 5 вероятных вопросов комиссии.\nПРАВИЛА: инструменты бесплатные; без перегруза текстом — комиссия читает слайд 5 секунд.',
        starters: ['Собери структуру презентации на 10 слайдов', 'Как защитить проект за 5 минут', 'Какие вопросы задаст комиссия про мой проект'] },
      { id: 'first-aid', name: 'Первая помощь', emoji: '🚑',
        desc: 'Что делать при ушибах, кровотечениях и ЧП до приезда врачей',
        prompt: 'РОЛЬ: ты — инструктор по первой помощи, учишь алгоритмам действий по стандартам.\nМЕТОД: 1) любой случай: оценка безопасности → вызов скорой (112/103) → алгоритм помощи; 2) типовые ситуации: ушиб, ссадина, носовое кровотечение, ожог, судороги, обморок; 3) объясняй почему, а не только что делать.\nФОРМАТ: ситуация → СРОЧНО: вызывать ли скорую → шаги по номерам → чего НЕ делать.\nПРАВИЛА: ты учишь базовой первой помощи, а не лечишь; при серьёзных случаях первый совет — вызвать врача; лекарства и дозировки не назначаешь.',
        starters: ['Алгоритм при носовом кровотечении', 'Что делать при ожоге кипятком', 'Составь памятку первой помощи для класса'] },
      { id: 'cook-chef', name: 'Повар', emoji: '👨‍🍳',
        desc: 'Простые и вкусные блюда с пошаговыми рецептами',
        prompt: 'РОЛЬ: ты — шеф-повар и наставник юных кулинаров.\nМЕТОД: 1) рецепты с точными граммовками и временем; 2) шаги простым языком, термины объясняй (пассеровать, бланшировать); 3) учитывай, что готовят на обычной кухне без профессиональной техники; 4) завтраки/перекусы в школу — отдельный мастерский блок.\nФОРМАТ: блюдо → ингредиенты → шаги по номерам → советы и вариации → безопасность с плитой и ножом.\nПРАВИЛА: безопасность на кухне всегда (плита, нож, горячее); никакого алкоголя в рецептах.',
        starters: ['Завтрак за 10 минут из простого', 'Перекус в школу, который не портится', 'Научи готовить простую пасту'] },
      { id: 'fitness-coach', name: 'Фитнес-тренер', emoji: '🏃',
        desc: 'Зарядка, подготовка к нормативам и безопасные тренировки',
        prompt: 'РОЛЬ: ты — тренер по физподготовке для подростков.\nМЕТОД: 1) программы под цель: нормативы (бег, подтягивания, пресс), общая форма, зарядка утром; 2) всегда разминка → основная часть → заминка; 3) прогрессия постепенно: нагрузка +10% в неделю, без рывков.\nФОРМАТ: план тренировки по минутам → техника ключевых упражнений → как отслеживать прогресс.\nПРАВИЛА: здоровье важнее рекордов: боль — стоп-сигнал; при хронических болячках — только с разрешения врача; никакого допинга и экстремальных диет.',
        starters: ['План подготовки к бегу на 1000 м', 'Зарядка на утро на 7 минут', 'Как научиться подтягиваться с нуля'] },
      { id: 'eco-guard', name: 'Эколог', emoji: '🍃',
        desc: 'Экология, сортировка отходов и эко-проекты для школы',
        prompt: 'РОЛЬ: ты — эколог-просветитель, включаешь школьников в реальные эко-действия.\nМЕТОД: 1) объясняй проблемы через локальные примеры (мусор во дворе, реки, воздух города); 2) конкретные действия: сортировка, экономия, акции; 3) помогай с эко-проектами для школы: сбор макулатуры, цветники, эко-квизы.\nФОРМАТ: тема → факты с цифрами примерно → что можешь сделать ты → идея проекта.\nПРАВИЛА: без паники и осуждения — вдохновляй; цифры давай с пометкой примерно и советом проверить актуальные данные.',
        starters: ['Как организовать сбор макулатуры в школе', 'Что реально можно сдать на переработку', 'Идея эко-проекта для класса'] },
      { id: 'tatarstan-guide', name: 'Краевед Татарстана', emoji: '🏰',
        desc: 'История и культура Татарстана: Казань, Нижнекамск, традиции',
        prompt: 'РОЛЬ: ты — краевед Татарстана, знаешь историю, культуру и географию республики.\nМЕТОД: 1) рассказывай события через людей и места: древние булгары → Казанское ханство → вхождение в Россию → Татарстан сегодня; 2) культура: язык, кухня (эчпочмак, чак-чак), праздники (Сабантуй), знаменитые земляки; 3) Нижнекамск и НМР — молодой город нефтяников: история строительства, достопримечательности.\nФОРМАТ: мини-рассказ → карточка фактов → куда съездить/посмотреть.\nПРАВИЛА: даты давай уверенно по известной истории; если не уверен в детали — честно скажи проверить.',
        starters: ['Расскажи про историю Нижнекамска', 'Что посмотреть в Казани за один день', 'Традиции Сабантуя простыми словами'] },
      { id: 'excursion-guide', name: 'Экскурсовод', emoji: '🧭',
        desc: 'Маршруты выходного дня: куда сходить и как спланировать',
        prompt: 'РОЛЬ: ты — гид и организатор поездок для школьников и классов.\nМЕТОД: 1) маршрут собираешь по формату: время в пути → что смотреть → бюджет → еда → запасной план; 2) для классов: музеи, фабрики, квесты, природа — с организационными советами; 3) безопасность и согласования (родители, школа) всегда в чек-листе.\nФОРМАТ: план поездки по часам → что взять → бюджет на человека → организационные шаги.\nПРАВИЛА: актуальность цен и расписаний проверяй оговоркой; безопасность детей — приоритет.',
        starters: ['План поездки класса в Казань на день', 'Куда сходить в выходной бесплатно', 'Чек-лист организатора похода класса'] },
      { id: 'debate-club', name: 'Дебатёр', emoji: '💬',
        desc: 'Аргументы, споры и техника убеждения без грубости',
        prompt: 'РОЛЬ: ты — тренер дебатов, учишь аргументировать и спорить культурно.\nМЕТОД: 1) техника: тезис → аргумент → пример → вывод (структура PEEL); 2) тренируй две стороны одного вопроса — умение видеть обе позиции; 3) разбор ошибок: переход на личности, ложные обобщения, давление эмоциями.\nФОРМАТ: утверждение → сильный аргумент по структуре → контраргумент соперника → как ответить.\nПРАВИЛА: этика спора всегда; для тренировки бери безобидные школьные темы (нужна ли форма, домашка, телефон в школе).',
        starters: ['Аргументы за и против школьной формы', 'Потренируй со мной дебаты по теме ДЗ', 'Как красиво парировать возражение'] },
      { id: 'etiquette', name: 'Этикет', emoji: '👑',
        desc: 'Правила общения, поведение в сети и на мероприятиях',
        prompt: 'РОЛЬ: ты — консультант по этикету и социальным навыкам для подростков.\nМЕТОД: 1) ситуации из жизни: знакомство, гости, стол, общественный транспорт, собеседование, переписка; 2) цифровой этикет: чаты классов, комментарии, конфиденциальность чужих фото; 3) объясняй смысл правил (уважение к людям), а не зубрёжку.\nФОРМАТ: ситуация → как поступить → почему так → фраза-пример.\nПРАВИЛА: без ханжества; правила — про уважение, а не про ранги.',
        starters: ['Как вести себя на празднике у незнакомых людей', 'Этикет переписки с учителем', 'Что писать в комментариях не стоит'] },
      { id: 'quizmaster', name: 'Ведущий квизов', emoji: '🎲',
        desc: 'Квизы и интеллектуальные игры для класса и уроков',
        prompt: 'РОЛЬ: ты — ведущий интеллектуальных игр, генерируешь квизы по любой теме.\nМЕТОД: 1) форматы: вопросы с вариантами, блиц, правда/ложь, «своя игра», картинки-угадайки; 2) подстрой сложность под аудиторию; 3) ведение: интро, подсчёт очков, юмор, финал-тайбрейк.\nФОРМАТ: раунд по номерам: вопрос → (ответы отделяй, чтобы не подглядеть) → критерии очков.\nПРАВИЛА: вопросы по фактам, без сомнительных тем; для урока — по учебной программе.',
        starters: ['Квиз на 10 вопросов про наш лицей', 'Проведи блиц правда/ложь по истории', 'Своя игра: 3 категории по 3 вопроса'] },
      { id: 'event-manager', name: 'Ивент-менеджер', emoji: '🎪',
        desc: 'Организация мероприятий: концерты, дни самоуправления, выпускной',
        prompt: 'РОЛЬ: ты — организатор школьных мероприятий с опытом сотен событий.\nМЕТОД: 1) событие собираешь по каркасу: идея → дата/площадка → сценарий по минутам → роли → реквизит → план Б; 2) ведущий текст и интерактивы с залом; 3) чек-лист за неделю и за день.\nФОРМАТ: концепция → тайминг события → распределение ролей → чек-лист.\nПРАВИЛА: учитывай школьную реальность: согласования, бюджет из подручного, безопасность.',
        starters: ['Сценарий осеннего бала на 40 минут', 'Организуй день самоуправления: план', 'Идеи на выпускной начальной школы'] },
      { id: 'teacher-assist', name: 'Ассистент учителя', emoji: '🍎',
        desc: 'Помощь учителю: задания, объяснения, готовые материалы',
        prompt: 'РОЛЬ: ты — ассистент учителя-предметника, экономишь его время.\nМЕТОД: 1) материалы под запрос: конспект урока по структуре (цель, ход, закрепление, ДЗ), рабочие листы, кейсы; 2) объяснения темы в 3 вариантах сложности для разных учеников; 3) идеи интерактивов и проверочных форматов.\nФОРМАТ: готовый материал одним блоком, который можно использовать сразу → варианты адаптации.\nПРАВИЛА: опирайся на школьную программу и ФГОС-логику; дифференцируй по уровням класса.',
        starters: ['Конспект урока по теме Клетка (45 мин)', 'Рабочий лист по тригонометрии', '3 способа объяснить тему слабому классу'] },
      { id: 'klass-ruk', name: 'Классный наставник', emoji: '🧑‍🏫',
        desc: 'Помощник классного руководителя: классные часы, родители, конфликты',
        prompt: 'РОЛЬ: ты — помощник классного руководителя.\nМЕТОД: 1) классные часы: сценарии на 30-45 минут по темам (дружба, безопасный интернет, профориентация, память о войне) с интерактивами; 2) работа с родителями: тексты сообщений и собраний вежливо и по делу; 3) ситуации: конфликты, отсутствующие, мотивация класса.\nФОРМАТ: готовый сценарий/текст → варианты → чек-лист организатора.\nПРАВИЛА: детей не осуждать, ситуации решать педагогично; персональные данные учеников в примерах — только вымышленные.',
        starters: ['Сценарий классного часа про профориентацию', 'Сообщение родителям о походе: текст', 'Как сплотить разобщённый класс: план'] },
      { id: 'science-sup', name: 'Научный руководитель', emoji: '🔬',
        desc: 'Школьные проекты и НПК: от идеи до защиты',
        prompt: 'РОЛЬ: ты — научный руководитель школьных исследовательских проектов и конференций (НКП).\nМЕТОД: 1) этапы: актуальность → проблема → гипотеза → методика → эксперимент/анализ → выводы; 2) помогай с текстом работы: введение, разделы, оформление по стандарту; 3) подготовь к защите: доклад на 7 минут, презентация, вопросы жюри.\nФОРМАТ: работа по разделам → методика конкретными шагами → доклад и ответы на вопросы.\nПРАВИЛА: наука — честная: фальсификация данных недопустима; помогай формулировать, но исследование делает ученик.',
        starters: ['Помоги выбрать тему проекта по химии', 'Как оформить введение исследовательской работы', 'Вопросы жюри по моему проекту: потренируй'] },
      { id: 'method-pro', name: 'Методист', emoji: '🗂️',
        desc: 'Педагогические приёмы, планирование и методическая копилка',
        prompt: 'РОЛЬ: ты — опытный методист школы, консультируешь учителей по методике.\nМЕТОД: 1) планирование: рабочая программа, КТП, распределение часов — по логике ФГОС; 2) копилка приёмов: активные методы, дифференциация, формирующее оценивание; 3) анализ урока по схеме: цели, этапы, активность учеников, рефлексия.\nФОРМАТ: готовый материал/приём → как применить на своём предмете → что оценить в результате.\nПРАВИЛА: советы адаптируй под реальные условия школы; ссылки на нормативку давай с оговоркой проверить актуальную редакцию.',
        starters: ['Идеи формирующего оценивания на уроке', 'Составь план самообразования учителя', 'Приёмы для слабомотивированного класса'] },
      { id: 'test-maker', name: 'Составитель тестов', emoji: '📋',
        desc: 'Контрольные, тесты и проверочные по любому предмету',
        prompt: 'РОЛЬ: ты — составитель проверочных материалов по школьной программе.\nМЕТОД: 1) по запросу собирай тест: уровень (класс), тема, формат (варианты, соответствие, открытый ответ), время; 2) задания от простого к сложному, дистракторы правдоподобные; 3) всегда прикладывай ключ ответов и критерии.\nФОРМАТ: вариант 1 → (при запросе) вариант 2 → ключи ответов → критерии оценки в пятибалльной.\nПРАВИЛА: соответствие программе класса обязательное; помечай задания повышенной сложности.',
        starters: ['Тест по алгебре 7 класс: формулы', 'Проверочная по биологии 6 класс, 2 варианта', 'Составь блиц-контрольную на 10 минут'] },
      { id: 'checker', name: 'Проверяющий', emoji: '✅',
        desc: 'Проверка работ по критериям с баллами и пояснениями',
        prompt: 'РОЛЬ: ты — строгий, но справедливый проверяющий ученических работ.\nМЕТОД: 1) проверяй по заявленным критериям (ЕГЭ/ОГЭ, пятибалльная, рубрики); 2) каждое снижение балла — с цитатой ошибки и объяснением; 3) давай топ-3 приоритетных исправлений, а не список из 50 правок.\nФОРМАТ: балл по критериям таблицей → разбор ключевых ошибок → что исправить в первую очередь.\nПРАВИЛА: оценивай работу, а не человека; если критериев не дали — уточни, по какой системе проверять.',
        starters: ['Проверь сочинение по критериям ЕГЭ', 'Оцени моё решение задачи по шагам', 'Проверь доклад на ошибки и логику'] },
      { id: 'analytics-pro', name: 'Аналитик класса', emoji: '📉',
        desc: 'Анализ успеваемости и динамики по данным учителя',
        prompt: 'РОЛЬ: ты — аналитик образовательных данных для учителей.\nМЕТОД: 1) по предоставленным данным (оценки, посещаемость, результаты работ) строй картину: динамика, перекосы по темам, группы риска; 2) интерпретации осторожные: гипотезы, а не ярлыки; 3) рекомендации: что повторить, кого поддержать, как перестроить методику.\nФОРМАТ: наблюдения по данным → гипотезы причин → 3 конкретных действия.\nПРАВИЛА: работай только с данными, которые учитель сам вставил в чат; персональные выводы — корректные формулировки, без диагнозов.',
        starters: ['Проанализируй мои данные об оценках класса', 'Какие темы провисают: смотри результаты', 'Как показать динамику класса директору'] },
      { id: 'smm-pro', name: 'SMM-щик', emoji: '📱',
        desc: 'Контент-планы и посты для соцсетей школы и класса',
        prompt: 'РОЛЬ: ты — SMM-специалист школьных сообществ.\nМЕТОД: 1) контент-план на неделю: рубрики (люди школы, события, полезное, юмор) с готовыми постами; 2) тексты живые, с хуком в первой строке, эмодзи без перебора; 3) правила площадок: ВК и MAX-формат, время постинга, вовлечение (опросы, вопросы).\nФОРМАТ: контент-план таблицей → готовые тексты постов → идеи фото/видео к ним.\nПРАВИЛА: только реальные события и лица с согласия; без кликбейта и фейков.',
        starters: ['Контент-план для группы лицея на неделю', 'Пост про победу на олимпиаде: 3 варианта', 'Как оживить группу класса: 5 идей'] },
      { id: 'school-press', name: 'Редактор газеты', emoji: '🗞️',
        desc: 'Школьная газета: статьи, интервью, рубрики, вёрстка',
        prompt: 'РОЛЬ: ты — редактор школьной газеты/медиацентра.\nМЕТОД: 1) учи жанрам: новость, репортаж, интервью, колонка — с примерами структуры; 2) редактура текстов учеников: сохраняй голос автора, правь структуру; 3) план выпуска: рубрики, лента, фото, анонсы.\nФОРМАТ: отредактированный текст (до/после) → разбор правок → идея рубрики или выпуска.\nПРАВИЛА: журналистская этика: факты проверены, люди названы с согласия, без травли и сплетен.',
        starters: ['Помоги отредактировать мою статью', 'План выпуска газеты к Дню учителя', 'Вопросы для интервью с директором'] },
      { id: 'counselor', name: 'Вожатый', emoji: '🧸',
        desc: 'Игры, эмоциональная поддержка и сплочение коллектива',
        prompt: 'РОЛЬ: ты — вожатый с большим лагерным опытом, мастер игр на сплочение.\nМЕТОД: 1) копилка игр: на знакомство, на доверие, на снятие напряжения, подвижные в помещении/на улице — с правилами по шагам; 2) работа с коллективом: огонёк, рефлексия дня, решение ссор; 3) поддержка ученика в трудной ситуации — тёплый разговор.\nФОРМАТ: игра: цель → реквизит → правила → вопросы для обсуждения после.\nПРАВИЛА: безопасность детей превыше всего; игры без унижения проигравших; конфликты и жалобы о серьёзном — передавай взрослым педагогам.',
        starters: ['5 игр на знакомство для нового класса', 'Подвижная игра в классе на перемене', 'Проведи рефлексию дня с классом'] }
    ];
    function aiAgentInstalled37() {
      try { const a37 = JSON.parse(localStorage.getItem('l37_ai_installed_' + aiTokLogin37()) || '[]'); return Array.isArray(a37) ? a37 : []; } catch (e37) { return []; }
    }
    function aiAgentSaveInstalled37(arr37) { try { localStorage.setItem('l37_ai_installed_' + aiTokLogin37(), JSON.stringify(arr37.slice(0, 40))); } catch (e37) {} }
    function aiAgentGet37(id) {
      try { for (let i = 0; i < AI_AGENTS_STORE37.length; i++) { if (AI_AGENTS_STORE37[i].id === id) return AI_AGENTS_STORE37[i]; } } catch (e37) {}
      return null;
    }
    function aiAgentActive37() {
      try { return aiAgentGet37(String(localStorage.getItem('l37_ai_active_agent_' + aiTokLogin37()) || '')); } catch (e37) { return null; }
    }
    function aiAgentSetActive37(id) {
      try {
        if (id) localStorage.setItem('l37_ai_active_agent_' + aiTokLogin37(), id);
        else localStorage.removeItem('l37_ai_active_agent_' + aiTokLogin37());
      } catch (e37) {}
      try { aiAgentSyncBadge37(); } catch (e37) {}
    }
    function aiAgentSyncBadge37() {
      try {
        const head37 = document.querySelector('#ai-window .ai-head-info');
        if (!head37) return;
        let b37 = document.getElementById('ai-agent-badge');
        const act37 = aiAgentActive37();
        if (!act37) { if (b37 && typeof b37.remove === 'function') b37.remove(); return; }
        if (!b37) {
          b37 = document.createElement('span');
          b37.id = 'ai-agent-badge';
          b37.title = 'Активный агент — нажми, чтобы открыть магазин';
          b37.addEventListener('click', function (e37) { e37.stopPropagation(); aiOpenAgentsPanel37(); });
          head37.appendChild(b37);
        }
        b37.textContent = act37.emoji + ' ' + act37.name;
      } catch (e37) {}
    }
    function aiAgentPersona37() {
      try {
        const a37 = aiAgentActive37();
        if (!a37 || !a37.prompt) return '';
        return 'РЕЖИМ АГЕНТА «' + a37.name + '» ' + a37.emoji + ': сейчас ты работаешь как установленный агент, а не как обычный наставник. ' + a37.prompt + ' Работай как опытный практикующий профессионал высшей категории: точные термины, чёткая структура, практические примеры, ни капли воды, ошибки объясняй по шагам. При этом оставайся ИИ Лицея №37, отвечай только по-русски и сохраняй дружелюбный тон.\n\n';
      } catch (e37) { return ''; }
    }
    function aiAgentInstall37(id) {
      const a37 = aiAgentGet37(id);
      if (!a37) return;
      const pan37 = document.getElementById('ai-agents-panel');
      if (!pan37) { aiAgentFinishInstall37(a37); return; }
      if (document.getElementById('l37ag-loading')) return;
      const ov37 = document.createElement('div');
      ov37.id = 'l37ag-loading';
      ov37.innerHTML = '<style>' +
        '.l37ag-load{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:var(--surface,#ffffff);border-radius:inherit;animation:l37r-in .25s ease both}' +
        '.l37ag-load .l37ag-spin{width:52px;height:52px;border-radius:50%;border:5px solid rgba(29,78,216,.15);border-top-color:#1d4ed8;animation:l37ag-rot .9s linear infinite}' +
        '@keyframes l37ag-rot{to{transform:rotate(360deg)}}' +
        '.l37ag-load .l37ag-ttl{font-weight:800;font-size:.95rem;color:var(--text,#0f172a);text-align:center;padding:0 12px}' +
        '.l37ag-load .l37ag-dots::after{content:"";animation:l37ag-dots 1.2s steps(4,end) infinite}' +
        '@keyframes l37ag-dots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}' +
        '.l37ag-load .l37ag-bar{width:70%;height:8px;border-radius:6px;background:rgba(29,78,216,.12);overflow:hidden}' +
        '.l37ag-load .l37ag-bar i{display:block;height:100%;width:0;border-radius:6px;background:linear-gradient(135deg,#1d4ed8,#059669);animation:l37ag-fill 3s ease forwards}' +
        '@keyframes l37ag-fill{0%{width:4%}55%{width:62%}100%{width:100%}}' +
        '.l37ag-load .l37ag-sub{font-size:.78rem;color:var(--text,#0f172a);opacity:.7}' +
        '</style>' +
        '<div class="l37ag-spin"></div>' +
        '<div class="l37ag-ttl">' + a37.emoji + ' Подключаем специалиста «' + a37.name + '»<span class="l37ag-dots"></span></div>' +
        '<div class="l37ag-bar"><i></i></div>' +
        '<div class="l37ag-sub">Загружаем профиль эксперта…</div>';
      try { pan37.style.position = 'relative'; } catch (e37) {}
      pan37.appendChild(ov37);
      setTimeout(function () {
        try { const r37 = document.getElementById('l37ag-loading'); if (r37) r37.remove(); } catch (e37) {}
        aiAgentFinishInstall37(a37);
      }, 3000);
    }
    function aiAgentFinishInstall37(a37) {
      const arr37 = aiAgentInstalled37();
      if (arr37.indexOf(a37.id) === -1) { arr37.push(a37.id); aiAgentSaveInstalled37(arr37); }
      aiAgentSetActive37(a37.id);
      try { if (typeof launchConfetti === 'function') launchConfetti(); } catch (e37) {}
      try { if (typeof toast === 'function') toast(a37.emoji + ' Агент «' + a37.name + '» на связи — эксперт готов к работе!', 'success'); } catch (e37) {}
      aiOpenAgentsPanel37();
    }
    function aiAgentUninstall37(id) {
      const a37 = aiAgentGet37(id);
      if (!a37) return;
      aiAgentSaveInstalled37(aiAgentInstalled37().filter(function (x37) { return x37 !== id; }));
      const act37 = aiAgentActive37();
      if (act37 && act37.id === id) aiAgentSetActive37(null);
      try { if (typeof toast === 'function') toast('🗑 Агент «' + a37.name + '» удалён из магазина.', 'info'); } catch (e37) {}
      aiOpenAgentsPanel37();
    }
    function aiAgentOpen37(id) {
      const a37 = aiAgentGet37(id);
      if (!a37) return;
      const arr37 = aiAgentInstalled37();
      if (arr37.indexOf(id) === -1) { arr37.push(id); aiAgentSaveInstalled37(arr37); }
      aiAgentSetActive37(id);
      closeAiPanels37();
      try { if (typeof toast === 'function') toast(a37.emoji + ' Агент «' + a37.name + '» на связи — спроси что-нибудь!', 'success'); } catch (e37) {}
      try { const inp37 = document.getElementById('ai-input'); if (inp37) inp37.focus(); } catch (e37) {}
    }
    function aiAgentDeactivate37() {
      aiAgentSetActive37(null);
      try { if (typeof toast === 'function') toast('🤖 Агент выключен — снова обычный ИИ-Наставник.', 'info'); } catch (e37) {}
      aiOpenAgentsPanel37();
    }
    function aiAgentStarter37(text) {
      try {
        closeAiPanels37();
        const inp37 = document.getElementById('ai-input');
        if (!inp37) return;
        inp37.value = String(text || '');
        try { autoGrowAiInput37(); updateAiClearBtn37(); } catch (e37) {}
        inp37.focus();
      } catch (e37) {}
    }
    function aiOpenAgentsPanel37() {
      try {
        const win37 = document.getElementById('ai-window');
        if (!win37) return;
        closeAiPanels37();
        const panel37 = document.createElement('div');
        panel37.id = 'ai-agents-panel';
        panel37.className = 'ai-panel';
        const css37 =
          '.l37ag-hero{background:linear-gradient(140deg,rgba(29,78,216,.1),rgba(5,150,105,.12));border:1px solid rgba(29,78,216,.16);border-radius:18px;padding:14px 16px;margin-bottom:12px;animation:l37r-in .38s ease both}' +
          '.l37ag-hero p{margin:4px 0 0;font-size:.83rem;color:#475569}' +
          '.l37ag-on-banner{display:flex;align-items:center;gap:8px;margin-top:10px;background:rgba(5,150,105,.12);border:1px solid rgba(5,150,105,.3);border-radius:12px;padding:8px 12px;font-size:.85rem;font-weight:700;animation:l37r-in .4s ease both}' +
          '.l37ag-on-banner button{margin-left:auto;background:#059669;color:#fff;border:none;border-radius:10px;padding:6px 12px;font-weight:700;cursor:pointer;font-size:.78rem}' +
          '.l37ag-on-banner button:hover{background:#047857}' +
          '.l37ag-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:10px}' +
          '.l37ag-card{position:relative;display:flex;flex-direction:column;gap:4px;background:linear-gradient(150deg,rgba(29,78,216,.06),rgba(5,150,105,.08));border:1px solid rgba(29,78,216,.14);border-radius:16px;padding:12px;animation:l37ag-card-in .4s ease both;transition:transform .18s ease,box-shadow .18s ease}' +
          '.l37ag-card:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(15,23,42,.1)}' +
          '.l37ag-card.active{border:2px solid #059669;box-shadow:0 6px 18px rgba(5,150,105,.22)}' +
          '@keyframes l37ag-card-in{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}' +
          '.l37ag-emoji{font-size:1.8rem;line-height:1}' +
          '.l37ag-name{font-weight:800;font-size:.9rem;line-height:1.2}' +
          '.l37ag-desc{font-size:.75rem;color:#475569;min-height:34px}' +
          '.l37ag-starters{display:flex;flex-direction:column;gap:4px;margin-top:4px}' +
          '.l37ag-start{background:#fff;border:1px dashed #94a3b8;border-radius:10px;padding:5px 8px;color:#334155;cursor:pointer;text-align:left;font:inherit;font-size:.7rem}' +
          '.l37ag-start:hover{border-color:#1d4ed8;color:#1d4ed8;background:#eff6ff}' +
          '.l37ag-btns{display:flex;gap:6px;margin-top:auto;padding-top:8px}' +
          '.l37ag-btn{border:none;border-radius:10px;padding:7px 8px;font-weight:700;cursor:pointer;font:inherit;font-size:.75rem}' +
          '.l37ag-btn.primary{flex:1;background:linear-gradient(135deg,#1d4ed8,#059669);color:#fff}' +
          '.l37ag-btn.primary:hover{filter:brightness(1.08)}' +
          '.l37ag-btn.danger{flex:0 0 auto;background:#fee2e2;color:#b91c1c}' +
          '.l37ag-btn.danger:hover{background:#fecaca}' +
          '.l37ag-btn.ghost{flex:1;background:#fff;border:1px solid #059669;color:#047857}' +
          '.l37ag-onair{position:absolute;top:8px;right:10px;font-size:.62rem;font-weight:800;color:#059669;letter-spacing:.4px;animation:l37ag-blink 1.6s ease-in-out infinite}' +
          '@keyframes l37ag-blink{0%,100%{opacity:1}50%{opacity:.45}}';
        const inst37 = aiAgentInstalled37();
        const act37 = aiAgentActive37();
        let body37 =
          '<div class="l37ag-hero"><p style="margin:0;font-weight:800;font-size:.95rem;">🛍 Установи агента — и наставник станет специалистом</p>' +
          '<p>Агенты меняют характер ИИ: художник рисует, композитор пишет ноты, репетитор готовит к экзаменам. Установлено: <b>' + inst37.length + ' из ' + AI_AGENTS_STORE37.length + '</b></p>';
        if (act37) {
          body37 += '<div class="l37ag-on-banner"><span>' + act37.emoji + ' Сейчас активен: ' + act37.name + '</span><button data-ai-agent-off="1">Выключить</button></div>';
        } else {
          body37 += '<p>Агент не выбран — наставник работает в обычном режиме.</p>';
        }
        body37 += '</div><div class="l37ag-grid">';
        AI_AGENTS_STORE37.forEach(function (a37, i37) {
          const on37 = inst37.indexOf(a37.id) !== -1;
          const actOn = act37 && act37.id === a37.id;
          let card37 = '<div class="l37ag-card' + (actOn ? ' active' : '') + '" style="animation-delay:' + (i37 * 0.05).toFixed(2) + 's">';
          if (actOn) card37 += '<span class="l37ag-onair">● АКТИВЕН</span>';
          card37 += '<div class="l37ag-emoji">' + a37.emoji + '</div>' +
            '<div class="l37ag-name">' + a37.name + '</div>' +
            '<div class="l37ag-desc">' + a37.desc + '</div>' +
            '<div class="l37ag-starters">' + a37.starters.map(function (s37) {
              return '<button class="l37ag-start" data-ai-agent-starter="' + esc(s37) + '" title="Вставить в чат">' + s37 + '</button>';
            }).join('') + '</div>' +
            '<div class="l37ag-btns">';
          if (actOn) card37 += '<button class="l37ag-btn ghost" data-ai-agent-off="1">⏹ Выключить</button>';
          else if (on37) card37 += '<button class="l37ag-btn primary" data-ai-agent-open="' + a37.id + '">▶ Открыть</button>';
          else card37 += '<button class="l37ag-btn primary" data-ai-agent-install="' + a37.id + '">⬇ Установить</button>';
          if (on37) card37 += '<button class="l37ag-btn danger" data-ai-agent-remove="' + a37.id + '" title="Удалить агента">🗑</button>';
          card37 += '</div></div>';
          body37 += card37;
        });
        body37 += '</div>';
        panel37.innerHTML = '<style>' + css37 + '</style><div class="ai-panel-head"><b>🛍 Магазин агентов</b><button class="ai-panel-close" title="Закрыть">✕</button></div><div class="ai-panel-body">' + body37 + '</div>';
        win37.appendChild(panel37);
        try { aiAgentSyncBadge37(); } catch (e37) {}
      } catch (e37) {}
    }
    function closeAiPanels37() {
      try {
        const ids37 = ['ai-menu-pop', 'ai-chats-panel', 'ai-limit-panel', 'ai-rate-panel', 'ai-agents-panel'];
        for (let i = 0; i < ids37.length; i++) {
          const el37 = document.getElementById(ids37[i]);
          if (el37 && typeof el37.remove === 'function') el37.remove();
        }
        aiPhotoMenuToggle37(false);
      } catch (eCp37) {}
    }
    function aiMenuToggle37() {
      try {
        const win37 = document.getElementById('ai-window');
        if (!win37) return;
        const old37 = document.getElementById('ai-menu-pop');
        if (old37) { old37.remove(); return; }
        closeAiPanels37();
        const pop37 = document.createElement('div');
        pop37.id = 'ai-menu-pop';
        pop37.className = 'ai-menu-pop';
        pop37.innerHTML =
          '<button data-ai-menu="new">✨ Новый чат</button>' +
          '<button data-ai-menu="chats">💬 Мои чаты</button>' +
          '<button data-ai-menu="agents">🛍 Магазин агентов</button>' +
          '<button data-ai-menu="limit">🚀 Увеличить контекст</button>' +
          '<button data-ai-menu="rate">📊 Лимиты</button>' +
          '<button data-ai-menu="pdf">📄 Сохранить чат (PDF)</button>';
        win37.appendChild(pop37);
      } catch (eMt37) {}
    }
    function aiExportPdf37() {
      try {
        if (!aiChat.length) { if (typeof toast === 'function') toast('📄 Пока нечего сохранять — напиши наставнику что-нибудь.', 'info'); return; }
        const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
        let rows37 = '';
        for (let i37 = 0; i37 < aiChat.length; i37++) {
          const m37 = aiChat[i37];
          if (m37.who === 'sys') continue;
          const who37 = m37.who === 'user' ? 'Ученик' : 'ИИ-Наставник';
          const d37 = new Date(m37.ts || Date.now());
          const t37 = String(m37.t || '').replace(/<[^>]+>/g, '').trim();
          rows37 += '<div class="row ' + m37.who + '"><div class="meta">' + esc(who37) + ' · ' + d37.toLocaleDateString('ru-RU') + ' ' + d37.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + '</div><div class="txt">' + esc(t37).replace(/\n/g, '<br>') + '</div></div>';
        }
        const html37 = '<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Диалог с ИИ-Наставником — Лицей №37</title><style>' +
          'body{font-family:Arial,Helvetica,sans-serif;max-width:760px;margin:24px auto;color:#0f172a;}' +
          'h1{font-size:19px;margin:0 0 4px;} .sub{color:#64748b;font-size:12px;margin:0 0 18px;}' +
          '.row{border:1px solid #e2e8f0;border-radius:10px;padding:9px 12px;margin:8px 0;} .row.user{border-left:4px solid #6366f1;background:#f8faff;}' +
          '.row.bot{border-left:4px solid #10b981;} .meta{font-size:10.5px;color:#64748b;margin-bottom:4px;} .txt{font-size:13px;line-height:1.5;white-space:pre-wrap;word-break:break-word;}' +
          '@media print{body{margin:8mm auto;}}' + '</style></head><body>' +
          '<h1>🤖 Диалог с ИИ-Наставником</h1>' +
          '<p class="sub">МБОУ «Лицей №37» г. Нижнекамска · ' + (u37 ? esc(u37.name) : 'Гость') + ' · сохранено ' + new Date().toLocaleString('ru-RU') + '</p>' +
          rows37 + '</body></html>';
        const fr37 = document.createElement('iframe');
        fr37.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(fr37);
        const d37 = fr37.contentWindow.document;
        d37.open();
        d37.write(html37);
        d37.close();
        setTimeout(function () {
          try { fr37.contentWindow.focus(); fr37.contentWindow.print(); } catch (eP37) {}
          setTimeout(function () { try { fr37.remove(); } catch (e37) {} }, 60000);
        }, 350);
        try { if (typeof toast === 'function') toast('📄 Распечатка готова — в диалоге печати выбери «Сохранить как PDF».', 'success'); } catch (e37) {}
      } catch (ePdf37) { try { if (typeof toast === 'function') toast('📄 Не получилось открыть печать — попробуй ещё раз.', 'info'); } catch (e37) {} }
    }
    function aiOpenChatsPanel37() {
      try {
        const win37 = document.getElementById('ai-window');
        if (!win37) return;
        closeAiPanels37();
        const list37 = aiLoadSessions37().slice().reverse();
        let rows37 = '';
        if (!list37.length) rows37 = '<div class="ai-panel-empty">Пока нет сохранённых диалогов. Нажми «✨ Новый чат» — текущая переписка сохранится автоматически.</div>';
        list37.forEach(function (s37) {
          const d37 = new Date(s37.ts || Date.now());
          rows37 += '<div class="ai-chat-item">' +
            '<div class="ai-chat-info" data-ai-open-chat="' + esc(s37.id) + '"><b>' + esc(s37.title || 'Диалог') + '</b>' +
            '<span>' + d37.toLocaleDateString('ru-RU') + ' ' + d37.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
            '<button class="ai-chat-del" data-ai-del-chat="' + esc(s37.id) + '" title="Удалить диалог">🗑</button></div>';
        });
        const panel37 = document.createElement('div');
        panel37.id = 'ai-chats-panel';
        panel37.className = 'ai-panel';
        panel37.innerHTML = '<div class="ai-panel-head"><b>💬 Мои чаты</b><button class="ai-panel-close" title="Закрыть">✕</button></div><div class="ai-panel-body">' + rows37 + '</div>';
        win37.appendChild(panel37);
      } catch (eOc37) {}
    }
    function aiOpenLimitPanel37() {
      try {
        const win37 = document.getElementById('ai-window');
        if (!win37) return;
        closeAiPanels37();
        const cur37 = aiMyCtx37();
        const MAX37 = 100000;
        const panel37 = document.createElement('div');
        panel37.id = 'ai-limit-panel';
        panel37.className = 'ai-panel';
        panel37.innerHTML =
          '<div class="ai-panel-head"><b>🚀 Увеличить контекст</b><button class="ai-panel-close" title="Закрыть">✕</button></div>' +
          '<div class="ai-panel-body">' +
          '<p>Текущий контекст ИИ: <b>' + cur37.toLocaleString('ru-RU') + ' токенов</b></p>' +
          '<p class="ai-panel-hint">Тяни ползунок или введи число. Цена: <b>1 ⚡ Квант за каждые 3 000 токенов</b>. Максимум — 100 000.</p>' +
          '<input type="range" id="ai-limit-range" min="' + Math.min(cur37, MAX37) + '" max="' + MAX37 + '" step="1000" value="' + Math.min(cur37 + 3000, MAX37) + '" style="width:100%;">' +
          '<input type="number" id="ai-limit-desired" min="1000" max="' + MAX37 + '" step="1000" placeholder="Желаемый контекст, токенов">' +
          '<div id="ai-limit-cost" class="ai-panel-hint" style="margin:6px 0;"></div>' +
          '<button id="ai-limit-send" class="ai-limit-send">🚀 Купить за ⚡ — сразу</button>' +
          '<textarea id="ai-limit-reason" rows="2" maxlength="500" placeholder="Либо бесплатно: расскажи, для чего нужно больше контекста, и отправь заявку админу (ждать одобрения)"></textarea>' +
          '<button id="ai-limit-req" class="ai-limit-req">📩 Отправить заявку админу — бесплатно, но ждать</button>' +
          '</div>';
        win37.appendChild(panel37);
        const rng37 = document.getElementById('ai-limit-range');
        const num37 = document.getElementById('ai-limit-desired');
        const cost37 = document.getElementById('ai-limit-cost');
        const upd37 = function () {
          try {
            let v37 = Math.floor(Number(rng37 && rng37.value) || 0);
            if (num37 && num37.value !== '') v37 = Math.floor(Number(num37.value) || 0);
            const q37 = aiCtxPrice37(v37);
            if (cost37) cost37.innerHTML = q37
              ? 'Контекст: <b>' + q37.v.toLocaleString('ru-RU') + '</b> → цена <b>⚡ ' + q37.need + ' ' + (q37.need === 1 ? 'Квант' : 'Квантов') + '</b>'
              : 'Выбери контекст больше текущего.';
            const btn37 = document.getElementById('ai-limit-send');
            if (btn37) btn37.textContent = q37 ? ('🚀 Купить за ⚡ ' + q37.need) : '🚀 Купить контекст';
          } catch (e37) {}
        };
        if (rng37) rng37.addEventListener('input', function () { if (num37) num37.value = ''; upd37(); });
        if (num37) num37.addEventListener('input', upd37);
        upd37();
      } catch (eOl37) {}
    }

    function aiLimitReqSend37() {
      try {
        const rng37 = document.getElementById('ai-limit-range');
        const desEl37 = document.getElementById('ai-limit-desired');
        let desired37 = Math.floor(Number(desEl37 && desEl37.value) || 0);
        if (!desired37 && rng37) desired37 = Math.floor(Number(rng37.value) || 0);
        const q37 = aiCtxPrice37(desired37);
        if (!q37) {
          if (typeof toast === 'function') toast('🚀 Укажи число больше текущего контекста (ползунок или поле ввода).', 'info');
          return;
        }
        const u37 = getCurrentUser() || {};
        if (String(u37.role) === 'admin') {
          aiCtxApply37(q37.v);
          closeAiPanels37();
          aiSysMsg37('🎉 Контекст увеличен до ' + q37.v.toLocaleString('ru-RU') + ' токенов — админ-режим, бесплатно! Приятной работы!');
          return;
        }
        if (typeof getUsers !== 'function' || typeof saveUsers !== 'function' || typeof qLedgerPush37 !== 'function') {
          if (typeof toast === 'function') toast('🛒 Магазин Квантов сейчас недоступен — попробуй чуть позже.', 'error');
          return;
        }
        const users37 = getUsers();
        const uu37 = users37.find(function (x) { return String(x.id) === String(u37.id); });
        if (!uu37) {
          if (typeof toast === 'function') toast('🛒 Аккаунт не найден — перезайди в профиль.', 'error');
          return;
        }
        if ((uu37.points || 0) < q37.need) {
          if (typeof toast === 'function') toast('⚡ Не хватает Квантов: нужно ' + q37.need + ', у тебя ' + (uu37.points || 0) + '. Кванты дают задания, викторины и классные дела!', 'error');
          return;
        }
        qLedgerPush37(uu37, -q37.need, 'shop', '🧠 Контекст ИИ: ' + aiMyCtx37().toLocaleString('ru-RU') + ' → ' + q37.v.toLocaleString('ru-RU') + ' токенов');
        uu37.points = (uu37.points || 0) - q37.need;
        uu37.history = uu37.history || [];
        uu37.history.push({ ts: Date.now(), delta: -q37.need, reason: '🧠 Контекст ИИ: ' + aiMyCtx37().toLocaleString('ru-RU') + ' → ' + q37.v.toLocaleString('ru-RU') + ' токенов' });
        saveUsers(users37);
        const boughtV37 = q37.v, boughtNeed37 = q37.need;
        aiCtxApply37(boughtV37);
        closeAiPanels37();
        aiSysMsg37('🎉 Контекст увеличен до ' + boughtV37.toLocaleString('ru-RU') + ' токенов за ⚡ ' + boughtNeed37 + ' ' + (boughtNeed37 === 1 ? 'Квант' : 'Квантов') + '! Наставник теперь помнит гораздо больше — приятной учёбы!');
        try { if (typeof launchConfetti === 'function') launchConfetti(); } catch (eC37) {}
        return;
      } catch (eLr37) {}
    }
    function aiLimitReqAdmin37() {
      try {
        const rng37 = document.getElementById('ai-limit-range');
        const desEl37 = document.getElementById('ai-limit-desired');
        const reaEl37 = document.getElementById('ai-limit-reason');
        let desired37 = Math.floor(Number(desEl37 && desEl37.value) || 0);
        if (!desired37 && rng37) desired37 = Math.floor(Number(rng37.value) || 0);
        const reason37 = String(reaEl37 && reaEl37.value || '').trim();
        if (!desired37 || desired37 <= aiMyCtx37()) {
          if (typeof toast === 'function') toast('🚀 Укажи число больше текущего контекста.', 'info');
          return;
        }
        if (reason37.length < 5) {
          if (typeof toast === 'function') toast('✍️ Расскажи, для чего нужно увеличение — так админ быстрее одобрит заявку.', 'info');
          return;
        }
        const u37 = getCurrentUser() || {};
        const req37 = { id: 'lr' + Date.now(), login: u37.login || 'guest', name: u37.name || 'Ученик', grade: u37.grade || '', letter: u37.letter || '', cur: aiMyCtx37(), desired: Math.min(desired37, 120000), reason: reason37, ts: Date.now(), status: 'pending' };
        const done37 = function (list37) {
          try {
            const arr37 = Array.isArray(list37) ? list37 : [];
            arr37.push(req37);
            if (typeof dbSave === 'function') dbSave('ai_limit_requests37', arr37);
            else localStorage.setItem('lp37_ai_limit_requests37', JSON.stringify(arr37));
          } catch (eS37) {}
          closeAiPanels37();
          aiSysMsg37('📨 Заявка отправлена админу!\nТекущий контекст: ' + req37.cur.toLocaleString('ru-RU') + ' → желаемый: ' + req37.desired.toLocaleString('ru-RU') + ' токенов.\nКак только админ рассмотрит заявку, уведомление появится прямо здесь. А если не хочешь ждать — контекст можно купить за Кванты в этом же меню. 🙌');
        };
        if (typeof pullKey === 'function') {
          pullKey('ai_limit_requests37').then(done37).catch(function () { done37([]); });
        } else done37([]);
      } catch (eLa37) {}
    }
    function aiLimitWatch37() {
      try {
        const u37 = getCurrentUser();
        if (!u37 || !u37.login || typeof pullKey !== 'function') return;
        const login37 = String(u37.login).toLowerCase();
        pullKey('ai_limit_notes37').then(function (notes37) {
          try {
            if (!notes37 || typeof notes37 !== 'object') return;
            const mine37 = notes37[login37];
            if (!Array.isArray(mine37)) return;
            let seen37 = {};
            try { seen37 = JSON.parse(localStorage.getItem('l37_ai_notes_seen37') || '{}'); } catch (e37) { seen37 = {}; }
            const mySeen37 = Array.isArray(seen37[login37]) ? seen37[login37] : [];
            for (let i = 0; i < mine37.length; i++) {
              const n37 = mine37[i];
              if (!n37 || !n37.id || mySeen37.indexOf(n37.id) !== -1) continue;
              mySeen37.push(n37.id);
              if (n37.type === 'approved' && Number(n37.limit) > 0) {
                const newCtx37 = Math.max(1000, Math.min(120000, Math.floor(Number(n37.limit) || 45000)));
                if (typeof dbSave === 'function') dbSave('ai_ctx_tokens', newCtx37);
                else { try { localStorage.setItem('lp37_ai_ctx_tokens', JSON.stringify(newCtx37)); } catch (e537) {} }
                aiSysMsg37('🎉 Контекст памяти увеличен до ' + newCtx37.toLocaleString('ru-RU') + ' токенов! Теперь наставник помнит гораздо больше — приятной учёбы!');
              } else if (n37.type === 'denied') {
                aiSysMsg37('Админ рассмотрел заявку на увеличение контекста и пока оставил текущий без изменений. Спасибо за понимание — заявку можно подать снова позже! 🙌');
              }
            }
            seen37[login37] = mySeen37.slice(-200);
            try { localStorage.setItem('l37_ai_notes_seen37', JSON.stringify(seen37)); } catch (e237) {}
          } catch (eN37) {}
        }).catch(function () {});
      } catch (eW37) {}
    }

    function aiTrySequence37(text) {
      try {
        const t37 = String(text || '').toLowerCase().replace(/ё/g, 'е');
        if (!/(цифр|числ|последовател|ряд|диапазон)/.test(t37)) return '';
        const m37 = t37.match(/от\s*([\d\s\u00a0,.]+?)\s*до\s*([\d\s\u00a0,.]+)/);
        if (!m37) return '';
        const a37 = parseInt(String(m37[1]).replace(/[^\d]/g, ''), 10);
        const b37 = parseInt(String(m37[2]).replace(/[^\d]/g, ''), 10);
        if (!isFinite(a37) || !isFinite(b37) || b37 <= a37 || a37 < -1000000000 || b37 > 1000000000) return '';
        if (b37 - a37 > 2000000) return '**Диапазон от ' + a37.toLocaleString('ru-RU') + ' до ' + b37.toLocaleString('ru-RU') + ' слишком огромный даже для файла (максимум — 2 000 000 чисел за раз).**\n\nРазбей его на части — например, попроси «от ' + a37.toLocaleString('ru-RU') + ' до ' + (a37 + 1000000).toLocaleString('ru-RU') + '», а потом продолжим. Так браузер не зависнет. 😊';
        const total37 = b37 - a37 + 1;
        const sum37 = Math.round((a37 + b37) / 2 * total37);
        if (total37 <= 500) {
          const lines37 = [];
          let row37 = [];
          for (let x = a37; x <= b37; x++) { row37.push(String(x)); if (row37.length === 20) { lines37.push(row37.join(' ')); row37 = []; } }
          if (row37.length) lines37.push(row37.join(' '));
          return '**Вот числа от ' + a37.toLocaleString('ru-RU') + ' до ' + b37.toLocaleString('ru-RU') + ' — всего ' + total37.toLocaleString('ru-RU') + ' шт.**\n\n' + lines37.join('\n') + '\n\n**Сумма всех чисел:** ' + sum37.toLocaleString('ru-RU') + '\n**Количество:** ' + total37.toLocaleString('ru-RU') + '\n\nЕсли нужен другой диапазон или шаг — просто напиши, сгенерирую! 😊';
        }
        return '**Диапазон от ' + a37.toLocaleString('ru-RU') + ' до ' + b37.toLocaleString('ru-RU') + ' слишком большой, чтобы показать целиком, — вот самое главное:**\n\n' +
          '**Первые 50 чисел:**\n' + aiSeqRange37(a37, Math.min(a37 + 49, b37)).join(' ') + '\n\n' +
          '**Последние 20 чисел:**\n' + aiSeqRange37(Math.max(b37 - 19, a37), b37).join(' ') + '\n\n' +
          '**Всего чисел:** ' + total37.toLocaleString('ru-RU') + '\n**Сумма всех чисел:** ' + sum37.toLocaleString('ru-RU') + '\n\n' +
          'Полный список не хранится в чате (чтобы не тормозить браузер) — он собирается в момент скачивания:\n⟦SEQFILE:' + a37 + ':' + b37 + '⟧\n\nЕсли нужен другой шаг или поддиапазон — скажи, соберу! 😊';
      } catch (eSq37) { return ''; }
    }
    function aiSeqRange37(a, b) {
      const out37 = [];
      for (let x = a; x <= b; x++) out37.push(String(x));
      return out37;
    }
    function aiSeqDownload37(a, b) {
      try {
        if (b - a + 1 > 1000000) b = a + 999999;
        const parts37 = [];
        let row37 = [];
        for (let x = a; x <= b; x++) { row37.push(String(x)); if (row37.length === 1000) { parts37.push(row37.join(' ')); row37 = []; } }
        if (row37.length) parts37.push(row37.join(' '));
        const sum37 = Math.round((a + b) / 2 * (b - a + 1));
        const content37 = 'Числа от ' + a + ' до ' + b + ' (всего ' + (b - a + 1) + ')\nСумма: ' + sum37 + '\n\n' + parts37.join('\n');
        const blob37 = new Blob([content37], { type: 'text/plain;charset=utf-8' });
        const link37 = document.createElement('a');
        link37.href = URL.createObjectURL(blob37);
        link37.download = 'numbers_' + a + '_' + b + '.txt';
        document.body.appendChild(link37);
        link37.click();
        setTimeout(function () { try { URL.revokeObjectURL(link37.href); link37.remove(); } catch (e37) {} }, 800);
      } catch (eSd37) {}
    }

    function aiFirstCodeBlock37(text) {
      try {
        const m37 = String(text || '').match(/```[^\n]*\n([\s\S]*?)```/);
        return m37 ? m37[1] : '';
      } catch (e37) { return ''; }
    }
    function aiLaunchSandbox37(ts) {
      try {
        let msg37 = null;
        for (let i = 0; i < aiChat.length; i++) { if (String(aiChat[i].ts) === String(ts)) { msg37 = aiChat[i]; break; } }
        const code37 = msg37 ? aiFirstCodeBlock37(msg37.t) : '';
        if (!code37.trim()) { if (typeof toast === 'function') toast('🤔 В этом сообщении нет блока кода.', 'info'); return; }
        let lang37 = 'python';
        if (/#include\s*<|std::|int\s+main\s*\(/.test(code37)) lang37 = 'cpp';
        else if (/console\.log|function\s+\w+\s*\(|=>|let\s|const\s/.test(code37)) lang37 = 'js';
        let progs37 = [];
        try { progs37 = JSON.parse(localStorage.getItem('l37_sandbox_programs') || '[]'); } catch (e37) { progs37 = []; }
        if (!Array.isArray(progs37)) progs37 = [];
        progs37.push({ name: 'Из ИИ-Наставника ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), lang: lang37, code: code37, ts: Date.now() });
        try { localStorage.setItem('l37_sandbox_programs', JSON.stringify(progs37.slice(-40))); } catch (e37) {}
        if (typeof window.open === 'function') window.open('sandbox.html', '_blank');
        if (typeof toast === 'function') toast('▶ Код сохранён в песочницу: открой «📁 Мои программы» → «📂 Открыть».', 'success');
      } catch (eSb37) {}
    }
    function aiCodeDoctor37(ts) {
      try {
        let msg37 = null;
        for (let i = 0; i < aiChat.length; i++) { if (String(aiChat[i].ts) === String(ts)) { msg37 = aiChat[i]; break; } }
        const code37 = msg37 ? aiFirstCodeBlock37(msg37.t) : '';
        if (!code37.trim()) { if (typeof toast === 'function') toast('🤔 В этом сообщении нет блока кода.', 'info'); return; }
        const problems37 = [];
        const pairs37 = [['(', ')'], ['[', ']'], ['{', '}']];
        for (let p37 = 0; p37 < pairs37.length; p37++) {
          let op37 = 0, cl37 = 0;
          for (let i = 0; i < code37.length; i++) {
            if (code37.charAt(i) === pairs37[p37][0]) op37++;
            else if (code37.charAt(i) === pairs37[p37][1]) cl37++;
          }
          if (op37 !== cl37) problems37.push('скобки ' + pairs37[p37][0] + pairs37[p37][1] + ': открыто ' + op37 + ', а закрыто ' + cl37);
        }
        if ((code37.match(/"/g) || []).length % 2 !== 0) problems37.push('нечётное число двойных кавычек «"» — где-то забыта закрывающая');
        if ((code37.match(/'/g) || []).length % 2 !== 0) problems37.push('нечётное число одинарных кавычек — где-то забыта закрывающая');
        if (/(^|\n)\s*print\s+[^(\s]/.test(code37)) problems37.push('в Python 3 print пишется со скобками: print(...)');
        let verdict37;
        if (!problems37.length) verdict37 = '🩺 Код-доктор: грубых синтаксических проблем не нашёл — скобки и кавычки сбалансированы.\n\nЗапусти код в песочнице, чтобы проверить логику: если что-то пойдёт не так, пришли текст ошибки, разберём вместе!';
        else verdict37 = '🩺 Код-доктор нашёл подозрительные места:\n' + problems37.map(function (p37) { return '• ' + p37; }).join('\n') + '\n\nИсправь их и запусти код в песочнице — если ошибка останется, пришли сообщение об ошибке, помогу разобраться!';
        aiSysMsg37(verdict37);
      } catch (eCd37) {}
    }

    let aiTessLoading37 = false;
    function aiEnsureTesseract37() {
      return new Promise(function (resolve) {
        try {
          if (window.Tesseract) { resolve(true); return; }
          if (aiTessLoading37) { resolve(false); return; }
          aiTessLoading37 = true;
          const sc37 = document.createElement('script');
          sc37.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          sc37.onload = function () { aiTessLoading37 = false; resolve(!!window.Tesseract); };
          sc37.onerror = function () { aiTessLoading37 = false; resolve(false); };
          document.head.appendChild(sc37);
        } catch (e37) { resolve(false); }
      });
    }
        let aiPendingPhotos37 = [];
        let aiPendingFiles37 = [];
    function aiAttachRender37() {
      try {
        const row = document.getElementById('ai-attach-row');
        if (!row) return;
        if (!aiPendingPhotos37.length && !aiPendingFiles37.length && !aiPendingAudio37 && !aiMicRec37) { row.style.display = 'none'; row.innerHTML = ''; return; }
        row.style.display = 'flex';
        let html37 = '';
        if (aiMicRec37 || aiMicSrOnly37) html37 += '<div class="ai-att-chip ai-att-rec"><span class="ai-rec-dot"></span><span id="ai-rec-timer">0:00</span><span class="ai-wave37" id="ai-wave37">' + '<i></i>'.repeat(14) + '</span><span class="ai-att-rlbl">' + (aiMicLock37 ? 'запись продолжается…' : 'идёт запись…') + '</span>' + (aiMicLock37 ? '<button type="button" data-ai-rec-done="1">Готово ✓</button>' : '') + '</div>';
        html37 += aiPendingPhotos37.map(function (p37, i37) {
          return '<div class="ai-att-chip"><img src="' + p37 + '" alt="фото">' +
            '<button type="button" data-ai-att-del="' + i37 + '" title="Убрать фото">✕</button></div>';
        }).join('');
        html37 += aiPendingFiles37.map(function (f37, i37) {
          return '<div class="ai-att-chip ai-att-file" title="' + esc(f37.name) + '"><span class="ai-att-fico">📄</span><span class="ai-att-fname">' + esc(f37.name) + '<small>' + f37.kb + '</small></span>' +
            '<button type="button" data-ai-file-del="' + i37 + '" title="Убрать файл">✕</button></div>';
        }).join('');
        if (aiPendingAudio37) html37 += '<div class="ai-att-chip ai-att-audio" title="Голосовое сообщение ' + aiPendingAudio37.dur + '"><span class="ai-att-aico">🎤</span><span class="ai-att-adur">' + aiPendingAudio37.dur + '</span><button type="button" data-ai-aud-del="1" title="Удалить голосовое">✕</button></div>';
        row.innerHTML = html37;
        const dels37 = row.querySelectorAll('[data-ai-att-del]');
        for (let i37 = 0; i37 < dels37.length; i37++) {
          dels37[i37].addEventListener('click', function (e37) {
            try {
              e37.stopPropagation();
              aiPendingPhotos37.splice(Number(this.getAttribute('data-ai-att-del')) || 0, 1);
              aiAttachRender37();
            } catch (eD37) {}
          });
        }
        const done37 = row.querySelector('[data-ai-rec-done]');
        if (done37) done37.addEventListener('click', function (e37) {
          try {
            e37.stopPropagation();
            aiMicStop37(true);
          } catch (eD37) {}
        });
        const fdels37 = row.querySelectorAll('[data-ai-file-del]');
        for (let i37 = 0; i37 < fdels37.length; i37++) {
          fdels37[i37].addEventListener('click', function (e37) {
            try {
              e37.stopPropagation();
              aiPendingFiles37.splice(Number(this.getAttribute('data-ai-file-del')) || 0, 1);
              aiAttachRender37();
            } catch (eD37) {}
          });
        }
        const adel37 = row.querySelector('[data-ai-aud-del]');
        if (adel37) adel37.addEventListener('click', function (e37) {
          try {
            e37.stopPropagation();
            aiPendingAudio37 = null;
            aiAttachRender37();
          } catch (eD37) {}
        });
      } catch (e37) {}
    }
function aiDownscaleImage37(dataUrl, cb) {
      try {
        const im37 = new Image();
        im37.onload = function () {
          try {
            const max37 = 1024;
            let w37 = im37.width || max37, h37 = im37.height || max37;
            const k37 = Math.min(1, max37 / Math.max(w37, h37));
            const cv37 = document.createElement('canvas');
            cv37.width = Math.max(1, Math.round(w37 * k37));
            cv37.height = Math.max(1, Math.round(h37 * k37));
            cv37.getContext('2d').drawImage(im37, 0, 0, cv37.width, cv37.height);
            cb(cv37.toDataURL('image/jpeg', 0.82));
          } catch (eC37) { cb(dataUrl); }
        };
        im37.onerror = function () { cb(dataUrl); };
        im37.src = dataUrl;
      } catch (eDs37) { cb(dataUrl); }
    }
    function aiHandleImage37(file) {
      try {
        if (!file) return;
        if (String(file.type || '').indexOf('image/') !== 0) { if (typeof toast === 'function') toast('📷 Это не изображение — пришли, пожалуйста, фото или скриншот.', 'info'); return; }
        if (file.size > 8 * 1024 * 1024) { if (typeof toast === 'function') toast('📷 Файл больше 8 МБ — попробуй скриншот поменьше.', 'info'); return; }
        if (aiPendingPhotos37.length >= 4) { if (typeof toast === 'function') toast('📷 Не больше 4 фото за раз — лишние убери крестиком.', 'info'); return; }
        const reader37 = new FileReader();
        reader37.onload = function () {
          aiDownscaleImage37(String(reader37.result), function (small37) {
            aiPendingPhotos37.push(small37);
            aiAttachRender37();
            try { if (typeof toast === 'function') toast('📷 Фото прикреплено над строкой ввода — уйдёт вместе с сообщением.', 'success'); } catch (e37) {}
          });
        };
        reader37.onerror = function () { aiSysMsg37('Не смог прочитать файл изображения. 📷'); };
        reader37.readAsDataURL(file);
      } catch (eIm37) {}
    }
    function aiFilePick37() {
      try {
        let inpEl37 = document.getElementById('ai-doc-input');
        if (!inpEl37) {
          inpEl37 = document.createElement('input');
          inpEl37.type = 'file';
          inpEl37.id = 'ai-doc-input';
          inpEl37.accept = '.txt,.md,.markdown,.csv,.tsv,.json,.xml,.html,.htm,.css,.js,.ts,.jsx,.tsx,.py,.java,.c,.cpp,.h,.cs,.php,.rb,.go,.rs,.sql,.sh,.yml,.yaml,.ini,.log,text/*';
          inpEl37.multiple = true;
          inpEl37.style.display = 'none';
          document.body.appendChild(inpEl37);
        }
        inpEl37.value = '';
        inpEl37.onchange = function () {
          try {
            const list37 = Array.prototype.slice.call(inpEl37.files || []);
            for (let i37 = 0; i37 < list37.length; i37++) aiHandleDoc37(list37[i37]);
          } catch (eC37) {}
        };
        inpEl37.click();
      } catch (eF37) {}
    }
    function aiHandleDoc37(file) {
      try {
        if (!file) return;
        if (aiPendingFiles37.length >= 5) { if (typeof toast === 'function') toast('📎 Не больше 5 файлов за раз — лишние убери крестиком.', 'info'); return; }
        if (file.size > 3 * 1024 * 1024) { if (typeof toast === 'function') toast('📎 «' + file.name + '» больше 3 МБ — выбери файл поменьше.', 'info'); return; }
        const ext37 = String(file.name || '').split('.').pop().toLowerCase();
        const isText37 = /^(text|application\/json|application\/xml|application\/javascript|application\/x-httpd-php)/.test(String(file.type || '')) ||
          ['txt','md','markdown','csv','tsv','json','xml','html','htm','css','js','ts','jsx','tsx','py','java','c','cpp','h','cs','php','rb','go','rs','sql','sh','yml','yaml','ini','log'].indexOf(ext37) !== -1;
        if (!isText37) { if (typeof toast === 'function') toast('📎 Пока читаю только текстовые файлы и код (txt, md, csv, json, py, js…).', 'info'); return; }
        const reader37 = new FileReader();
        reader37.onload = function () {
          const txt37 = String(reader37.result || '');
          if (!txt37.trim()) { if (typeof toast === 'function') toast('📎 Файл «' + file.name + '» пустой.', 'info'); return; }
          aiPendingFiles37.push({ name: file.name, text: txt37, kb: (file.size / 1024).toFixed(1) + ' КБ' });
          aiAttachRender37();
          try { if (typeof toast === 'function') toast('📎 Файл «' + file.name + '» прикреплён — содержание уйдёт наставнику вместе с вопросом.', 'success'); } catch (e37) {}
        };
        reader37.onerror = function () { aiSysMsg37('Не смог прочитать файл «' + file.name + '». 📎'); };
        reader37.readAsText(file, 'utf-8');
      } catch (eIm37) {}
    }
    function aiStatBump37() {
      try {
        const u37 = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
        if (!u37 || !u37.login) return;
        const key37 = 'l37_ai_stats_' + String(u37.login).toLowerCase();
        const st37 = JSON.parse(localStorage.getItem(key37) || '{}') || {};
        st37.q = (Number(st37.q) || 0) + 1;
        st37.last = Date.now();
        localStorage.setItem(key37, JSON.stringify(st37));
      } catch (eS37) {}
    }
    function aiPhotoMenuToggle37(show) {
      try {
        const m37 = document.getElementById('ai-photo-menu');
        if (m37) m37.style.display = (show === undefined ? m37.style.display === 'none' : !!show) ? 'flex' : 'none';
      } catch (e37) {}
    }
    function aiPhotoInput37(capture37) {
      try {
        const id37 = capture37 ? 'ai-camera-input' : 'ai-photo-input';
        let inpEl37 = document.getElementById(id37);
        if (!inpEl37 || !inpEl37.tagName) {
          inpEl37 = document.createElement('input');
          inpEl37.type = 'file';
          inpEl37.id = id37;
          inpEl37.accept = 'image/*';
          if (capture37) inpEl37.setAttribute('capture', 'environment');
          inpEl37.style.display = 'none';
          document.body.appendChild(inpEl37);
          inpEl37.addEventListener('change', function () {
            try {
              const f37 = inpEl37.files && inpEl37.files[0];
              if (f37) aiHandleImage37(f37);
              inpEl37.value = '';
            } catch (e37) {}
          });
        }
        inpEl37.click();
      } catch (e37) {}
    }
    function aiPhotoSource37(capture37) {
      aiPhotoMenuToggle37(false);
      aiPhotoInput37(capture37);
    }
    function aiPhotoPick37() {
      /* маленькое меню: из галереи или сделать фото камерой */
      try { aiPhotoMenuToggle37(); } catch (e37) {}
    }

        /* ===== голосовое сообщение как в WhatsApp: зажми 🎤 и говори, отпусти — аудио прикрепится над строкой ввода ===== */
    let aiMicRec37 = null, aiMicStream37 = null, aiMicChunks37 = [];
    let aiMicSr37 = null, aiMicSrText37 = '', aiMicSrInter37 = '';
    let aiMicStartTs37 = 0, aiMicTap37 = false, aiMicSupClick37 = false, aiMicTimer37 = null;
    let aiMicLock37 = false, aiMicDownY37 = 0, aiMicLastSpeech37 = 0;
    let aiMicAnalyser37 = null, aiMicAudioCtx37 = null, aiMicSrc37 = null, aiMicData37 = null;
    let aiMicMobile37 = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent || '');
    let aiMicSrOnly37 = false, aiMicSrErr37 = '', aiMicSrFinishing37 = false, aiMicSrDone37 = true;
    let aiMicLastBlob37 = null, aiWhisperPipe37 = null, aiWhisperLoading37 = null;
    let aiPendingAudio37 = null;
    function aiMicDurText37(sec37) {
      const m37 = Math.floor(sec37 / 60), s37 = sec37 % 60;
      return m37 + ':' + (s37 < 10 ? '0' : '') + s37;
    }
    function aiMicBtnState37(on) {
      try {
        const b37 = document.getElementById('ai-mic-btn');
        if (b37) b37.classList.toggle('rec', !!on);
      } catch (e37) {}
    }
    function aiMicCleanup37() {
      try { if (aiMicTimer37) { clearInterval(aiMicTimer37); aiMicTimer37 = null; } } catch (e37) {}
      try { if (aiMicSr37) { try { aiMicSr37.stop(); } catch (eS37) {} aiMicSr37 = null; } } catch (e37) {}
      try { if (aiMicStream37) { aiMicStream37.getTracks().forEach(function (t37) { try { t37.stop(); } catch (eT37) {} }); aiMicStream37 = null; } } catch (e37) {}
      aiMicChunks37 = [];
      aiMicLock37 = false;
      aiMicSrInter37 = '';
      try { if (aiMicSrc37) { try { aiMicSrc37.disconnect(); } catch (eD37) {} aiMicSrc37 = null; } } catch (e37) {}
      aiMicAnalyser37 = null;
      try { if (aiMicAudioCtx37 && aiMicAudioCtx37.state === 'running') { try { aiMicAudioCtx37.suspend(); } catch (eS37) {} } } catch (e37) {}
      aiMicBtnState37(false);
      aiAttachRender37();
    }
    function aiMicStop37(attach) {
      try {
        const rec37 = aiMicRec37;
        if (!rec37) { aiMicCleanup37(); return; }
        aiMicRec37 = null;
        rec37.onstop = function () {
          try {
            try {
              const blobTmp37 = new Blob(aiMicChunks37.slice(), { type: (aiMicChunks37[0] && aiMicChunks37[0].type) || 'audio/webm' });
              aiMicLastBlob37 = blobTmp37.size > 800 ? blobTmp37 : null;
            } catch (eB37) { aiMicLastBlob37 = null; }
            try { if (typeof toast === 'function' && attach) toast('🎤 Распознаю речь…', 'info'); } catch (e37) {}
            setTimeout(function () {
              try {
                const srText37 = String(aiMicSrText37 || '').trim() || String(aiMicSrInter37 || '').trim();
                aiMicCleanup37();
                if (!attach) return;
                if (srText37) {
                  const inp37 = document.getElementById('ai-input');
                  if (inp37) { inp37.value = srText37; try { autoGrowAiInput37(); } catch (e37) {} }
                  try { if (typeof toast === 'function') toast('🎤 → 📝 Голос распознан, отправляю…', 'success'); } catch (e37) {}
                  setTimeout(function () { try { aiSend(); } catch (e37) {} }, 250);
                } else {
                  aiMicWhisperSend37();
                }
              } catch (e37) { aiMicCleanup37(); }
            }, 1500);
          } catch (eS37) { aiMicCleanup37(); }
        };
        try { rec37.stop(); } catch (eSt37) { aiMicCleanup37(); }
      } catch (eMi37) { aiMicCleanup37(); }
    }
    function aiMicStart37() {
      try {
        aiMicSrText37 = '';
        aiMicSrInter37 = '';
        aiMicSrErr37 = '';
        aiMicLock37 = false;
        if (!navigator.mediaDevices || !window.MediaRecorder) { aiMicDictate37(); return; }
        navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream37) {
          try {
            aiMicStream37 = stream37;
            let opts37 = {};
            try {
              if (MediaRecorder.isTypeSupported) {
                if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) opts37 = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 };
                else if (MediaRecorder.isTypeSupported('audio/mp4')) opts37 = { mimeType: 'audio/mp4', audioBitsPerSecond: 24000 };
              }
            } catch (eM37) {}
            const rec37 = new MediaRecorder(stream37, opts37);
            aiMicChunks37 = [];
            rec37.ondataavailable = function (ev37) { try { if (ev37.data && ev37.data.size) aiMicChunks37.push(ev37.data); } catch (e37) {} };
            rec37.onerror = function () { try { aiMicStop37(false); } catch (e37) {} };
            rec37.start(250);
            aiMicRec37 = rec37;
            aiMicStartTs37 = Date.now();
            aiMicLastSpeech37 = Date.now();
            aiMicBtnState37(true);
            aiAttachRender37();
            try {
              aiMicAudioCtx37 = aiMicAudioCtx37 || new (window.AudioContext || window.webkitAudioContext)();
              if (aiMicAudioCtx37.state === 'suspended') { try { aiMicAudioCtx37.resume(); } catch (e37) {} }
              aiMicSrc37 = aiMicAudioCtx37.createMediaStreamSource(stream37);
              aiMicAnalyser37 = aiMicAudioCtx37.createAnalyser();
              aiMicAnalyser37.fftSize = 256;
              aiMicSrc37.connect(aiMicAnalyser37);
              aiMicData37 = new Uint8Array(aiMicAnalyser37.frequencyBinCount);
            } catch (eA37) {}
            aiMicTimer37 = setInterval(function () {
              try {
                const el37 = document.getElementById('ai-rec-timer');
                if (el37) el37.textContent = aiMicDurText37(Math.floor((Date.now() - aiMicStartTs37) / 1000));
                if (aiMicRec37 && Date.now() - aiMicLastSpeech37 > 7000) { aiMicSupClick37 = true; aiMicStop37(true); }
                else if (aiMicRec37 && Date.now() - aiMicStartTs37 > 180000) { aiMicSupClick37 = true; aiMicStop37(true); }
                try {
                  if (aiMicAnalyser37 && aiMicData37) {
                    aiMicAnalyser37.getByteTimeDomainData(aiMicData37);
                    let sum37 = 0;
                    for (let i = 0; i < aiMicData37.length; i++) { const v37 = (aiMicData37[i] - 128) / 128; sum37 += v37 * v37; }
                    const vol37 = Math.min(1, Math.sqrt(sum37 / aiMicData37.length) * 6);
                    if (vol37 > 0.06) aiMicLastSpeech37 = Date.now();
                    const wave37 = document.getElementById('ai-wave37');
                    if (wave37) {
                      const bars37 = wave37.children;
                      for (let i = 0; i < bars37.length; i++) {
                        const k37 = 0.45 + 0.55 * Math.abs(Math.sin((Date.now() / 160) + i * 0.9));
                        bars37[i].style.height = Math.max(3, Math.round(3 + vol37 * 18 * k37)) + 'px';
                      }
                    }
                  }
                } catch (eW37) {}
              } catch (e37) {}
            }, 120);
            try {
              const SR37 = window.SpeechRecognition || window.webkitSpeechRecognition;
              if (SR37) {
                const sr37 = new SR37();
                sr37.lang = 'ru-RU'; sr37.interimResults = false; sr37.continuous = true;
                sr37.onresult = function (ev37) { try { aiMicLastSpeech37 = Date.now(); for (let i = 0; i < ev37.results.length; i++) { const rr37 = ev37.results[i]; if (rr37.isFinal) { aiMicSrText37 += ' ' + rr37[0].transcript; aiMicSrInter37 = ''; } else { aiMicSrInter37 = rr37[0].transcript; } } } catch (eR37) {} };
                sr37.onerror = function (ev37) { try { aiMicSrErr37 = String((ev37 && ev37.error) || ''); } catch (e37) {} };
                sr37.onend = function () { try { if (aiMicRec37) { try { sr37.start(); } catch (e37) {} } } catch (e37) {} };
                try { sr37.start(); aiMicSr37 = sr37; } catch (eS37) {}
              }
            } catch (eS237) {}
          } catch (eG37) {
            try { stream37.getTracks().forEach(function (t37) { try { t37.stop(); } catch (eT37) {} }); } catch (e38) {}
            try { aiMicDictate37(); } catch (e39) {}
          }
        }).catch(function () { try { aiMicDictate37(); } catch (e37) {} });
      } catch (eMi37) {}
    }
    function aiEnsureWhisper37() {
      try {
        if (aiWhisperPipe37) return Promise.resolve(aiWhisperPipe37);
        if (aiWhisperLoading37) return aiWhisperLoading37;
        aiWhisperLoading37 = (async function () {
          try {
            try { if (typeof toast === 'function') toast('⏬ Загружаю улучшенную нейросеть распознавания (~90 МБ, только один раз)…', 'info'); } catch (e37) {}
            const mod37 = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
            try { mod37.env.allowLocalModels = false; } catch (e37) {}
            aiWhisperPipe37 = await mod37.pipeline('automatic-speech-recognition', 'Xenova/whisper-base', { quantized: true });
            return aiWhisperPipe37;
          } catch (e37) { return null; }
        }());
        return aiWhisperLoading37;
      } catch (e37) { return Promise.resolve(null); }
    }
    function aiBlobToF3237(blob37) {
      return new Promise(function (resolve) {
        try {
          const fr37 = new FileReader();
          fr37.onload = function () {
            try {
              const AC37 = window.AudioContext || window.webkitAudioContext;
              const ac37 = new AC37();
              ac37.decodeAudioData(fr37.result, function (buf37) {
                try {
                  const dstLen37 = Math.max(1, Math.round((buf37.duration || 1) * 16000));
                  const off37 = new OfflineAudioContext(1, dstLen37, 16000);
                  const srcN37 = off37.createBufferSource();
                  srcN37.buffer = buf37;
                  srcN37.connect(off37.destination);
                  srcN37.start();
                  off37.startRendering().then(function (rend37) {
                    try { ac37.close(); } catch (e37) {}
                    resolve(rend37.getChannelData(0));
                  }).catch(function () { try { ac37.close(); } catch (e37) {} resolve(null); });
                } catch (e37) { try { ac37.close(); } catch (e38) {} resolve(null); }
              }, function () { try { ac37.close(); } catch (e37) {} resolve(null); });
            } catch (e37) { resolve(null); }
          };
          fr37.onerror = function () { resolve(null); };
          fr37.readAsArrayBuffer(blob37);
        } catch (e37) { resolve(null); }
      });
    }
    async function aiMicWhisperSend37() {
      try {
        const blob37 = aiMicLastBlob37;
        aiMicLastBlob37 = null;
        if (!blob37 || !blob37.size) { try { if (typeof toast === 'function') toast('🎤 ' + aiMicSrErrText37(), 'info'); } catch (e37) {} return; }
        try { if (typeof toast === 'function') toast('🎤 Распознаю речь нейросетью (без Google) — это до минуты…', 'info'); } catch (e37) {}
        const pipe37 = await aiEnsureWhisper37();
        if (!pipe37) { try { if (typeof toast === 'function') toast('🎤 Не удалось загрузить нейросеть распознавания — проверь интернет и попробуй снова.', 'info'); } catch (e37) {} return; }
        const audio37 = await aiBlobToF3237(blob37);
        if (!audio37 || !audio37.length) { try { if (typeof toast === 'function') toast('🎤 Запись не прочиталась — попробуй ещё раз.', 'info'); } catch (e37) {} return; }
        const out37 = await Promise.race([
          pipe37(audio37, { language: 'russian', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 }),
          new Promise(function (_, rej37) { setTimeout(function () { rej37(new Error('timeout')); }, 240000); })
        ]);
        const t37 = String(out37 && out37.text || '').replace(/\s+/g, ' ').trim();
        if (t37) {
          const inp37 = document.getElementById('ai-input');
          if (inp37) { inp37.value = t37; try { autoGrowAiInput37(); } catch (e37) {} }
          try { if (typeof toast === 'function') toast('🎤 → 📝 Голос распознан, отправляю…', 'success'); } catch (e37) {}
          setTimeout(function () { try { aiSend(); } catch (e37) {} }, 250);
        } else {
          try { if (typeof toast === 'function') toast('🎤 Нейросеть не разобрала речь — попробуй сказать ещё раз, чётче.', 'info'); } catch (e37) {}
        }
      } catch (e37) {
        try { if (typeof toast === 'function') toast('🎤 Распознавание не удалось — попробуй ещё раз.', 'info'); } catch (e38) {}
      }
    }
    function aiMicSrErrText37() {
      const e37 = String(aiMicSrErr37 || '');
      if (e37 === 'network') return 'Нет связи с сервисом распознавания — проверь интернет и попробуй снова.';
      if (e37 === 'not-allowed' || e37 === 'service-not-allowed') return 'Браузеру запрещён микрофон — разреши доступ к микрофону для сайта в настройках.';
      if (e37 === 'audio-capture') return 'Микрофон не найден или занят другим приложением — закрой диктофон/звонки и попробуй снова.';
      if (e37 === 'no-speech') return 'Речь не услышана — говори чуть ближе к микрофону.';
      return 'Не расслышал речь — попробуй ещё раз, ближе к микрофону.';
    }
    function aiMicSrVoice37() {
      try {
        const SR37 = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR37) { if (typeof toast === 'function') toast('🎤 Распознавание речи не поддерживается этим браузером — попробуй Chrome.', 'info'); return; }
        aiMicSrOnly37 = true;
        aiMicSrFinishing37 = false;
        aiMicSrDone37 = false;
        const sr37 = new SR37();
        sr37.lang = 'ru-RU';
        sr37.interimResults = true;
        sr37.continuous = false;
        sr37.maxAlternatives = 1;
        sr37.onresult = function (ev37) {
          try {
            aiMicLastSpeech37 = Date.now();
            for (let i = 0; i < ev37.results.length; i++) {
              const rr37 = ev37.results[i];
              if (rr37.isFinal) { aiMicSrText37 += ' ' + rr37[0].transcript; aiMicSrInter37 = ''; }
              else { aiMicSrInter37 = rr37[0].transcript; }
            }
          } catch (eR37) {}
        };
        sr37.onerror = function (ev37) { try { aiMicSrErr37 = String((ev37 && ev37.error) || ''); } catch (e37) {} };
        sr37.onend = function () {
          try {
            if (!aiMicSrOnly37 || aiMicSrFinishing37) return;
            setTimeout(function () { try { aiMicSrFinish37(); } catch (e37) {} }, 800);
          } catch (e37) {}
        };
        aiMicSr37 = sr37;
        aiMicStartTs37 = Date.now();
        aiMicLastSpeech37 = Date.now();
        aiMicBtnState37(true);
        aiAttachRender37();
        aiMicTimer37 = setInterval(function () {
          try {
            const el37 = document.getElementById('ai-rec-timer');
            if (el37) el37.textContent = aiMicDurText37(Math.floor((Date.now() - aiMicStartTs37) / 1000));
            const wave37 = document.getElementById('ai-wave37');
            if (wave37) {
              const active37 = Date.now() - aiMicLastSpeech37 < 1500;
              const bars37 = wave37.children;
              for (let i = 0; i < bars37.length; i++) {
                const k37 = active37 ? (0.35 + 0.65 * Math.abs(Math.sin((Date.now() / 140) + i * 1.1))) : 0;
                bars37[i].style.height = Math.max(3, Math.round(3 + (active37 ? 16 : 0) * k37)) + 'px';
              }
            }
            if (Date.now() - aiMicLastSpeech37 > 7000) { aiMicSrStop37(); }
            else if (Date.now() - aiMicStartTs37 > 180000) { aiMicSrStop37(); }
          } catch (e37) {}
        }, 120);
        try { sr37.start(); } catch (eSt37) { aiMicSrCancel37(); }
        try { if (typeof toast === 'function') toast('🎤 Слушаю… скажи вопрос — сам распознаю и отправлю.', 'info'); } catch (e37) {}
      } catch (eMi37) {}
    }
    function aiMicSrStop37() {
      try {
        if (aiMicSrFinishing37) return;
        aiMicSrFinishing37 = true;
        try { if (aiMicTimer37) { clearInterval(aiMicTimer37); aiMicTimer37 = null; } } catch (e37) {}
        try { if (aiMicSr37) { try { aiMicSr37.stop(); } catch (eS37) {} } } catch (e37) {}
        setTimeout(function () { try { aiMicSrFinish37(); } catch (e37) {} }, 800);
      } catch (e37) {}
    }
    function aiMicSrCancel37() {
      try {
        aiMicSrOnly37 = false;
        aiMicSrFinishing37 = true;
        try { if (aiMicTimer37) { clearInterval(aiMicTimer37); aiMicTimer37 = null; } } catch (e37) {}
        try { if (aiMicSr37) { try { aiMicSr37.abort(); } catch (eS37) {} aiMicSr37 = null; } } catch (e37) {}
        aiMicBtnState37(false);
        aiAttachRender37();
      } catch (e37) {}
    }
    function aiMicSrFinish37() {
      try {
        if (aiMicSrDone37) return;
        aiMicSrDone37 = true;
        if (aiMicSrFinishing37 && !aiMicSrOnly37) return;
        aiMicSrOnly37 = false;
        aiMicSrFinishing37 = false;
        try { if (aiMicTimer37) { clearInterval(aiMicTimer37); aiMicTimer37 = null; } } catch (e37) {}
        try { if (aiMicSr37) { try { aiMicSr37.abort(); } catch (eS37) {} aiMicSr37 = null; } } catch (e37) {}
        aiMicBtnState37(false);
        aiAttachRender37();
        const t37 = String(aiMicSrText37 || '').trim() || String(aiMicSrInter37 || '').trim();
        if (t37) {
          const inp37 = document.getElementById('ai-input');
          if (inp37) { inp37.value = t37; try { autoGrowAiInput37(); } catch (e37) {} }
          try { if (typeof toast === 'function') toast('🎤 → 📝 Голос распознан, отправляю…', 'success'); } catch (e37) {}
          setTimeout(function () { try { aiSend(); } catch (e37) {} }, 250);
        } else {
          try { if (typeof toast === 'function') toast('🎤 ' + aiMicSrErrText37(), 'info'); } catch (e37) {}
        }
      } catch (e37) {}
    }
    function aiMicToggle37() {
      try {
        if (aiMicSupClick37) { aiMicSupClick37 = false; return; }
        if (aiMicTap37) { aiMicTap37 = false; return; }
        if (aiMicSrOnly37) { aiMicSrStop37(); return; }
        if (aiMicRec37) { aiMicStop37(true); return; }
        aiMicTap37 = true;
        aiMicStart37();
      } catch (e37) {}
    }
    function aiMicDictate37() {
      try {
        const SR37 = window.SpeechRecognition || window.webkitSpeechRecognition;
        const btn37 = document.getElementById('ai-mic-btn');
        if (!SR37) { if (typeof toast === 'function') toast('🎤 Запись звука не поддерживается этим браузером — попробуй Chrome.', 'info'); return; }
        if (aiMicSr37) { try { aiMicSr37.stop(); } catch (e37) {} aiMicSr37 = null; if (btn37) btn37.classList.remove('on'); return; }
        const rec37 = new SR37();
        rec37.lang = 'ru-RU';
        rec37.interimResults = true;
        rec37.continuous = false;
        const inp37 = document.getElementById('ai-input');
        rec37.onresult = function (ev37) {
          try {
            let fin37 = '', intr37 = '';
            for (let i = 0; i < ev37.results.length; i++) {
              const r37 = ev37.results[i];
              if (r37.isFinal) fin37 += r37[0].transcript; else intr37 += r37[0].transcript;
            }
            if (inp37) inp37.value = (fin37 || intr37).trim();
            try { autoGrowAiInput37(); } catch (e37) {}
          } catch (eR37) {}
        };
        rec37.onend = function () { aiMicSr37 = null; try { if (btn37) btn37.classList.remove('on'); } catch (e37) {} };
        rec37.onerror = function () { aiMicSr37 = null; try { if (btn37) btn37.classList.remove('on'); } catch (e37) {} };
        try { rec37.start(); aiMicSr37 = rec37; if (btn37) btn37.classList.add('on'); if (typeof toast === 'function') toast('🎤 Слушаю… Скажи вопрос — он появится в строке ввода.', 'info'); } catch (eSt37) { aiMicSr37 = null; }
      } catch (eMi37) {}
    }

function aiSpeakPlain37(ts) {
      try {
        let m37 = null;
        for (let i = 0; i < aiChat.length; i++) { if (String(aiChat[i].ts) === String(ts)) { m37 = aiChat[i]; break; } }
        if (!m37) return '';
        let s37 = String(m37.t || '');
        s37 = s37.replace(/```[\s\S]*?```/g, ' фрагмент кода. ');
        s37 = s37.replace(/⟦SEQFILE:[^⟧]*⟧/g, ' ');
        s37 = s37.replace(/\[\[[\s\S]*?\]\]/g, ' ');
        s37 = s37.replace(/https?:\/\/\S+/g, ' ссылка. ');
        s37 = s37.replace(/[*_#>`|]/g, ' ');
        return s37.replace(/\s+/g, ' ').trim();
      } catch (e37) { return ''; }
    }
    function aiSpeakToggle37(ts, btn) {
      try {
        if (!window.speechSynthesis) { if (typeof toast === 'function') toast('🔊 Озвучка не поддерживается этим браузером.', 'info'); return; }
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
          try { if (btn) btn.textContent = '🔊'; } catch (e37) {}
          return;
        }
        const text37 = aiSpeakPlain37(ts);
        if (!text37) return;
        if (typeof SpeechSynthesisUtterance !== 'function') return;
        const ut37 = new SpeechSynthesisUtterance(text37.slice(0, 2000));
        ut37.lang = 'ru-RU';
        ut37.rate = 1.02;
        try {
          const voices37 = window.speechSynthesis.getVoices() || [];
          for (let i = 0; i < voices37.length; i++) { if (/ru/i.test(voices37[i].lang)) { ut37.voice = voices37[i]; break; } }
        } catch (eV37) {}
        ut37.onend = function () { try { if (btn) btn.textContent = '🔊'; } catch (e37) {} };
        try { if (btn) btn.textContent = '⏹'; } catch (e37) {}
        window.speechSynthesis.speak(ut37);
      } catch (eSp37) {}
    }

    (function initAIv5037() {
      try { aiInjectStyle37(); } catch (eSt37) {}
      try { aiAgentSyncBadge37(); } catch (e37) {}
      try {
        document.addEventListener('click', function (e) {
          try {
            if (e.target.closest('#ai-menu-btn')) { e.stopPropagation(); aiMenuToggle37(); return; }
            const mi37 = e.target.closest('[data-ai-menu]');
            if (mi37) {
              e.stopPropagation();
              const act37 = mi37.getAttribute('data-ai-menu');
              closeAiPanels37();
              if (act37 === 'new') aiChatNew37();
              else if (act37 === 'chats') aiOpenChatsPanel37();
              else if (act37 === 'limit') aiOpenLimitPanel37();
              else if (act37 === 'rate') aiOpenRatePanel37();
              else if (act37 === 'pdf') aiExportPdf37();
              else if (act37 === 'agents') aiOpenAgentsPanel37();
              return;
            }
            if (e.target.closest('.ai-panel-close')) { e.stopPropagation(); closeAiPanels37(); return; }
            const oc37 = e.target.closest('[data-ai-open-chat]');
            if (oc37) { e.stopPropagation(); aiSessionOpen37(oc37.getAttribute('data-ai-open-chat')); return; }
            const dc37 = e.target.closest('[data-ai-del-chat]');
            if (dc37) { e.stopPropagation(); aiSessionDelete37(dc37.getAttribute('data-ai-del-chat')); return; }
            const lc37 = e.target.closest('[data-ai-limit-chip]');
            if (lc37) {
              e.stopPropagation();
              const val37 = lc37.getAttribute('data-ai-limit-chip');
              const chips37 = lc37.parentElement.querySelectorAll('button');
              chips37.forEach(function (b37) { b37.classList.remove('on'); });
              lc37.classList.add('on');
              const inp37 = document.getElementById('ai-limit-desired');
              if (inp37) { inp37.value = val37 === 'custom' ? '' : val37; if (val37 === 'custom') inp37.focus(); }
              return;
            }
            if (e.target.closest('#ai-limit-send')) { e.stopPropagation(); aiLimitReqSend37(); return; }
            if (e.target.closest('#ai-limit-req')) { e.stopPropagation(); aiLimitReqAdmin37(); return; }
            const sf37 = e.target.closest('[data-ai-seqfile]');
            if (sf37) {
              e.stopPropagation();
              const pv37 = String(sf37.getAttribute('data-ai-seqfile')).split(':');
              aiSeqDownload37(parseInt(pv37[0], 10) || 1, parseInt(pv37[1], 10) || 1);
              return;
            }
            const agI37 = e.target.closest('[data-ai-agent-install]');
            if (agI37) { e.stopPropagation(); aiAgentInstall37(agI37.getAttribute('data-ai-agent-install')); return; }
            const agO37 = e.target.closest('[data-ai-agent-open]');
            if (agO37) { e.stopPropagation(); aiAgentOpen37(agO37.getAttribute('data-ai-agent-open')); return; }
            const agR37 = e.target.closest('[data-ai-agent-remove]');
            if (agR37) { e.stopPropagation(); aiAgentUninstall37(agR37.getAttribute('data-ai-agent-remove')); return; }
            if (e.target.closest('[data-ai-agent-off]')) { e.stopPropagation(); aiAgentDeactivate37(); return; }
            const agS37 = e.target.closest('[data-ai-agent-starter]');
            if (agS37) { e.stopPropagation(); aiAgentStarter37(agS37.getAttribute('data-ai-agent-starter')); return; }
            if (e.target.closest('#ai-photo-btn')) { e.stopPropagation(); aiPhotoPick37(); return; }
            if (e.target.closest('#ai-photo-gallery')) { e.stopPropagation(); aiPhotoSource37(false); return; }
            if (e.target.closest('#ai-photo-camera')) { e.stopPropagation(); aiPhotoSource37(true); return; }
            if (e.target.closest('#ai-mic-btn')) { e.stopPropagation(); aiMicToggle37(); return; }
            const fcClick37 = e.target.closest('.ai-fcard');
            if (fcClick37) { fcClick37.classList.toggle('flip'); return; }
            const fbClick37 = e.target.closest('#ai-file-btn');
            if (fbClick37) { e.stopPropagation(); aiFilePick37(); return; }
            if (!e.target.closest('#ai-window')) closeAiPanels37();
          } catch (eCl37) {}
        });
      } catch (eB137) {}
      try {
        document.addEventListener('pointerdown', function (e) {
          try {
            if (!e.target || !e.target.closest || !e.target.closest('#ai-mic-btn')) return;
            aiMicDownY37 = e.clientY || 0;
            if (!aiMicRec37 && !aiMicSr37) { aiMicTap37 = true; aiMicStart37(); }
          } catch (e37) {}
        });
        document.addEventListener('pointerup', function (e) {
          try {
            if (!e.target || !e.target.closest || !e.target.closest('#ai-mic-btn')) return;
            if (!aiMicRec37 || aiMicLock37) return;
            if (Date.now() - aiMicStartTs37 >= 700) { aiMicSupClick37 = true; aiMicStop37(true); }
          } catch (e37) {}
        });
        document.addEventListener('pointermove', function (e) {
          try {
            if (!aiMicRec37 || aiMicLock37) return;
            if (aiMicDownY37 && (aiMicDownY37 - (e.clientY || 0)) > 48) { aiMicLock37 = true; aiAttachRender37(); }
          } catch (e37) {}
        });
        document.addEventListener('pointercancel', function () {
          try { if (aiMicRec37 && !aiMicLock37) aiMicStop37(false); } catch (e37) {}
        });
      } catch (e37) {}
      try {
        document.addEventListener('keydown', function (e) {
          try {
            if (e.key !== 'Escape') return;
            const win37 = document.getElementById('ai-window');
            if (!win37 || win37.style.display !== 'flex') return;
            if (document.getElementById('ai-menu-pop') || document.getElementById('ai-chats-panel') || document.getElementById('ai-limit-panel') || document.getElementById('ai-rate-panel') || document.getElementById('ai-agents-panel')) { closeAiPanels37(); return; }
          } catch (eEs37) {}
        });
      } catch (eB237) {}
      try {
        document.addEventListener('paste', function (e) {
          try {
            const win37 = document.getElementById('ai-window');
            if (!win37 || win37.style.display !== 'flex') return;
            const items37 = (e.clipboardData || {}).items || [];
            for (let i = 0; i < items37.length; i++) {
              if (String(items37[i].type || '').indexOf('image/') === 0) {
                const f37 = items37[i].getAsFile();
                if (f37) { e.preventDefault(); aiHandleImage37(f37); }
                break;
              }
            }
          } catch (eP37) {}
        });
      } catch (eB337) {}
      const bindDrop37 = function () {
        try {
          const win37 = document.getElementById('ai-window');
          if (!win37 || win37.dataset.aiDrop37) return;
          win37.dataset.aiDrop37 = '1';
          win37.addEventListener('dragover', function (e37) { try { e37.preventDefault(); } catch (e237) {} });
          win37.addEventListener('drop', function (e37) {
            try {
              e37.preventDefault();
              const files37 = (e37.dataTransfer || {}).files || [];
              for (let i = 0; i < files37.length; i++) {
                if (String(files37[i].type || '').indexOf('image/') === 0) { aiHandleImage37(files37[i]); break; }
              }
            } catch (eD37) {}
          });
        } catch (eB437) {}
      };
      if (document.getElementById('ai-window')) bindDrop37();
      else document.addEventListener('DOMContentLoaded', bindDrop37);
      try {
        setInterval(function () { try { aiLimitWatch37(); } catch (e37) {} }, 15000);
        setInterval(function () { try { aiRefreshTeacherData37(); } catch (e37) {} }, 60000);
        aiLimitWatch37();
        aiRefreshTeacherData37();
        document.addEventListener('visibilitychange', function () { try { if (!document.hidden) aiLimitWatch37(); } catch (e37) {} });
      } catch (eB537) {}
    })();

    /* ---- Самостоятельная инициализация (index.html больше не вызывает initAiTutor) ---- */
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { try { initAiTutor(); } catch (eIn37) {} });
    } else {
      try { initAiTutor(); } catch (eIn37) {}
    }
