/* ============================================================
   ai-engine.js — МОЗГ «ИИ-Наставника 37» (v4.9 Persona Engine + Hugging Face + мини-справка + Википедия + стриминг)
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
      return String(u.name).split(' ')[0] || u.name;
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
      aiChat.push({ who: 'user', t: text, ts: Date.now() });
      if (aiChat.length > 20) aiChat = aiChat.slice(-20);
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
      if (aiChat.length > 22) aiChat = aiChat.slice(-22);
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

    async function aiAnswer(text) {
      const origQ37 = text;
      try { const fx37 = aiLayoutFix37(text); if (fx37) text = fx37; } catch (eFx37) {}
      const cmd37 = aiTryCommand37(text);
      if (cmd37) return cmd37;
      const calc37 = aiTryCalculator37(text);
      if (calc37) { aiLastAnswer37 = calc37; aiLastFacts37 = []; return calc37; }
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
        win.style.maxHeight = Math.max(240, Math.round(vv.height - 14)) + 'px';
        win.style.bottom = Math.round(kbH + 12) + 'px';
      } catch (eVv37) {}
    }

    function aiToggle(force) {
      const win = document.getElementById('ai-window');
      const fab = document.getElementById('ai-fab');
      const open = force !== undefined ? force : win.style.display !== 'flex';
      win.style.display = open ? 'flex' : 'none';
      fab.style.display = open ? 'none' : 'flex';
      if (open) aiViewportSync37();
      else { try { win.style.maxHeight = ''; win.style.bottom = ''; } catch (eRst37) {} }
      if (open && !aiGreeted) {
        aiGreeted = true;
        const u = getCurrentUser();
        let hello = aiPick(AI_HI).replace('{name}', aiName());
        if (u) hello += ' Я вижу, ты из ' + classIdOf(u.grade, u.letter) + ' класса — здорово!';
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
  document.getElementById('ai-send').addEventListener('click', function () { aiSend(); });
} catch (errInit37) { try { console.error("Инициализация модуля:", errInit37); } catch (eI37) {} }
    try {
  document.getElementById('ai-input').addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); aiSend(); }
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
      { match: ['привет', 'здравствуй', 'здравствуйте', 'приветствую', 'хай', 'ку', 'доброе утро', 'добрый день', 'добрый вечер', 'hello', 'hi'], say: [
        'Привет, {name}! 👋 Рад тебя видеть — я ИИ-Наставник Лицея №37. Спрашивай про учёбу, лицей, предметы или код — во всём помогу!',
        'Здравствуй, {name}! 😊 Я на связи и готов помочь: школьные темы, лицейские вопросы, программирование — выбирай любое направление.',
        'Приветствую, {name}! 🤗 Отлично, что заглянул — задавай любой вопрос, и мы разберём его по порядку.',
        'Привет, {name}! 👋 Я в отличном рабочем настроении — база знаний загружена и готова к работе. А как проходит твой день? И с чем нужна помощь: учёба, Лицей №37 или код?'
      ] },
      { match: ['а у тебя', 'а твои', 'а ты как', 'а как у тебя'], say: [
        'У меня всё отлично — база знаний загружена, энциклопедия на связи, и я полон энергии! ⚡ Моё любимое занятие — помогать тебе разбираться в учёбе. Чем займёмся?',
        'Спасибо, что спросил! 😊 Я всегда в хорошем настроении, когда могу помочь с уроками или рассказать что-то новое. Давай выберем тему!',
        'Всё прекрасно — готов к вопросам! 🤗 Кстати, если что-то по учёбе никак не даётся, давай начнём именно с этого.'
      ] },
      { match: ['как дела', 'как ты', 'как жизнь', 'как настроение', 'как успехи', 'как оно', 'как поживаешь'], say: [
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
        aiCsvStore37.length = 0;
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
              const idx = aiCsvStore37.length - 1;
              let t = '<div class="ai-table-wrap"><button class="ai-csv-btn" data-ai-csv="' + idx + '">📊 Скачать в Excel (.csv)</button><table class="ai-table">';
              cells.forEach(function (r, ri) {
                t += '<tr>' + r.map(function (c) { return (ri === 0 ? '<th>' : '<td>') + c + (ri === 0 ? '</th>' : '</td>'); }).join('') + '</tr>';
              });
              t += '</table></div>';
              out.push(t);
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
        return '<div class="ai-meta">' + badge + '<span class="ai-time">' + localClock(m.ts) + '</span></div>';
      } catch (eMm37) { return ''; }
    }

    function aiSources37(m) {
      try {
        if (!m || m.who !== 'bot' || !m.t) return '';
        const urls = String(m.t).match(/https?:\/\/[^\s)"'<>]+/g);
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
        return '';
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
        wrap.innerHTML = '<div class="ai-welcome"><div class="aw-logo">🤖</div><h3>ИИ-Наставник 37</h3><p>Привет' + (u ? ', ' + esc(u.name) : '') + '! Я помогу с учёбой, расскажу о Лицее №37, найду информацию в интернете и сгенерирую викторину. Напиши вопрос или выбери подсказку ниже 👇</p></div>';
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
        if (m.who === 'user') {
          html += '<div class="ai-msg user">' + esc(m.t) +
            (i === lastUserIdx ? '<button class="ai-retry-btn" data-ai-retry="' + esc(m.t) + '">↻ Повторить</button>' : '') +
            '</div>';
        } else {
          html += '<div class="ai-msg bot">' + aiMsgMeta37(m) + '<div class="ai-body">' + aiMdRender37(m.t) + '</div>' + aiSources37(m) + aiActions37(m, i === lastBotIdx) + '</div>';
        }
        return html;
      }).join('');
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
        const stopBtn = document.createElement('button');
        stopBtn.className = 'ai-stop-btn';
        stopBtn.textContent = '⏹ Остановить генерацию';
        wrap.appendChild(stopBtn);
        stopBtn.addEventListener('click', function () { aiStopGen37 = true; });
        const target = bubble.querySelector('.ai-type-target');
        const full = String(msg.t || '');
        let pos = 0;
        try {
          if (typeof bubble.scrollIntoView === 'function') bubble.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (eSv37) { try { bubble.scrollIntoView(); } catch (eSv237) {} }
        const iv = setInterval(function () {
          try {
            if (aiStopGen37) pos = full.length;
            pos = Math.min(full.length, pos + 5);
            if (target) target.innerHTML = aiMdRender37(full.slice(0, pos));
            if (pos >= full.length) {
              clearInterval(iv);
              try { stopBtn.remove(); } catch (eSr37) {}
              bubble.innerHTML = aiMsgMeta37(msg) + '<div class="ai-body">' + aiMdRender37(msg.t) + '</div>' + aiSources37(msg) + aiActions37(msg, true);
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
        aiAddStep37('🔍 Ищу в базе знаний Лицея №37...');
        aiThoughtTimers37.push(setTimeout(function () { aiAddStep37('⚙️ Анализирую запрос...'); }, 800));
        aiThoughtTimers37.push(setTimeout(function () { aiAddStep37('✨ Синтезирую ответ...'); }, 1600));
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
        if (sb) sb.classList.toggle('busy', !!busy);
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
    function updateAiClearBtn37() {
      try {
        const inp = document.getElementById('ai-input');
        const btn = document.getElementById('ai-clear-input');
        if (btn) btn.style.display = (inp && inp.value.length > 0) ? 'flex' : 'none';
      } catch (eUc37) {}
    }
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

    async function aiSendPolish37() {
      const inp = document.getElementById('ai-input');
      if (!inp) return;
      const text = inp.value.trim();
      if (!text || aiBusy) return;
      inp.value = '';
      autoGrowAiInput37();
      updateAiClearBtn37();
      try {
        const st = polishLsGet('ai_state', {});
        st.draft = '';
        polishLsSet('ai_state', st);
      } catch (eDr37) {}
      aiUserScrolled37 = false;
      aiGreeted = true;
      aiChat.push({ who: 'user', t: text, ts: Date.now() });
      if (aiChat.length > 22) aiChat = aiChat.slice(-22);
      try { aiRememberUser(text); } catch (eRm37) {}
      aiBusy = true;
      aiStopGen37 = false;
      try {
        try { setAiHeadStatus37('🧠 Думаю...', true); } catch (eHd37) {}
        try { renderAiMsgs(); } catch (eRn37) {}
        try { startThoughts37(); } catch (eTh37) {}
        let answer;
        try { answer = await aiAnswer(text); }
        catch (eAn37) { answer = 'Ой, что-то пошло не так 🙈 Попробуй спросить ещё раз — я на связи!'; }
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
          if (aiChat.length > 22) aiChat = aiChat.slice(-22);
          await aiType37(msg);
          try { completionFeedback37(); } catch (eCf237) {}
        }
      } catch (eSd37) {
        try { finishThoughts37(true); } catch (eFt37) {}
        try { setAiHeadStatus37('● Готов помочь', false); } catch (eHd337) {}
        try { renderAiMsgs(); } catch (eRn337) {}
      } finally {
        aiBusy = false;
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
          if (u) hello += ' Я вижу, ты из ' + classIdOf(u.grade, u.letter) + ' класса — здорово!';
          hello += ' Я — ИИ-Наставник Лицея №37 🤖 Могу рассказать о школе, Нижнекамске и Татарстане, помочь с Python, физикой и математикой, найти информацию в интернете и сгенерировать викторину. Спроси что-нибудь! 😊';
          aiChat.push({ who: 'bot', t: hello, ts: Date.now(), mode: 'dialog', rating: 0 });
          if (aiChat.length > 22) aiChat = aiChat.slice(-22);
        }
        restoreAiState37();
        renderAiMsgs();
        setTimeout(function () { try { const i = document.getElementById('ai-input'); if (i) i.focus(); } catch (e37) {} }, 100);
      } else {
        persistAiState37();
        win.style.display = 'none';
        fab.style.display = 'flex';
        try { win.style.maxHeight = ''; win.style.bottom = ''; } catch (eRst37) {}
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
      try {
        const lbtn = document.getElementById('ai-link-btn');
        if (lbtn && !lbtn.dataset.aiBound37) {
          lbtn.dataset.aiBound37 = '1';
          lbtn.addEventListener('click', function (e) {
            e.stopPropagation();
            const url = prompt('Вставь ссылку, которую мне прочитать:', 'https://');
            if (!url) return;
            const inp = document.getElementById('ai-input');
            if (inp) { inp.value = (inp.value ? inp.value + ' ' : '') + url; autoGrowAiInput37(); updateAiClearBtn37(); inp.focus(); }
          });
        }
      } catch (errAI37) { try { console.error('Инициализация модуля:', errAI37); } catch (eI37) {} }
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


    /* ---- Самостоятельная инициализация (index.html больше не вызывает initAiTutor) ---- */
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { try { initAiTutor(); } catch (eIn37) {} });
    } else {
      try { initAiTutor(); } catch (eIn37) {}
    }
