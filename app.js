(() => {
  const FOODS = window.FORJA_FOODS || [];
  const STORAGE_KEY = 'forja_dieta_state_v1';
  const THEME_KEY = 'forja_dieta_theme_v1';
  const API_SESSION_KEY = 'forja_gemini_key';

  const MICRO_TARGETS = [
    { key: 'zinc', label: 'Zinco', unit: 'mg', target: 15, hint: 'carne vermelha ou fígado' },
    { key: 'magnesium', label: 'Magnésio', unit: 'mg', target: 420, hint: 'abacate, banana ou castanha-do-pará' },
    { key: 'vitB12', label: 'Vitamina B12', unit: 'µg', target: 2.4, hint: 'ovos, carne bovina ou fígado' },
    { key: 'iron', label: 'Ferro', unit: 'mg', target: 10, hint: 'patinho, fígado ou ovos' },
    { key: 'potassium', label: 'Potássio', unit: 'mg', target: 3400, hint: 'batata-doce, inhame, banana ou abacate' },
    { key: 'vitC', label: 'Vitamina C', unit: 'mg', target: 90, hint: 'laranja, mamão, morango ou abacaxi' },
    { key: 'vitD', label: 'Vitamina D', unit: 'UI', target: 600, hint: 'salmão, sardinha, ovos (+ sol diário)' },
  ];

  const DHT_HABITS = [
    { id: 'sol', name: 'Sol matinal (15–30 min)', detail: 'Vitamina D endógena e ritmo circadiano', tag: 'Vit D + T' },
    { id: 'sono', name: 'Sono profundo (7h30–8h+)', detail: 'Pico noturno de síntese de Testo e DHT', tag: 'Base hormonal' },
    { id: 'gordura-boa', name: 'Gorduras naturais + colesterol', detail: 'Ovos inteiros, carne vermelha ou manteiga (matéria-prima hormonal)', tag: '5α-redutase' },
    { id: 'zero-alcool', name: 'Zero álcool e ultraprocessados', detail: 'Evita aromatização e queda aguda de T/DHT', tag: 'Proteção' },
    { id: 'hidratacao', name: 'Água + eletrólitos (sal integral)', detail: 'Volume sanguíneo, treino e recuperação', tag: 'Performance' },
    { id: 'estresse', name: 'Controle de estresse / respiração', detail: 'Reduz cortisol, que compete com a testosterona', tag: 'Anti-cortisol' },
  ];

  const SPORTS_CATALOG = {
    musculacao: { label: 'Musculação / Força', kcalPerMin: 6.5, dhtWeight: 1.0, badge: 'Alto DHT' },
    sprints: { label: 'Sprints / HIIT', kcalPerMin: 11.0, dhtWeight: 1.0, badge: 'Alto DHT' },
    lutas: { label: 'Luta / Jiu-Jitsu / Boxe', kcalPerMin: 9.5, dhtWeight: 1.0, badge: 'Alto DHT' },
    futebol: { label: 'Futebol / Esporte coletivo', kcalPerMin: 8.0, dhtWeight: 0.8, badge: 'Bom estímulo' },
    corrida: { label: 'Corrida / Cardio', kcalPerMin: 9.0, dhtWeight: 0.7, badge: 'Cardio' },
    natacao: { label: 'Natação / Ciclismo', kcalPerMin: 8.0, dhtWeight: 0.75, badge: 'Cardio' },
    caminhada: { label: 'Caminhada', kcalPerMin: 4.0, dhtWeight: 0.5, badge: 'Ativo' },
  };

  const SUPPLEMENTS_CATALOG = [
    { id: 'creatina', name: 'Creatina Monohidratada (5g)', detail: 'Força, ATP e suporte clássico à razão DHT/Testo', tag: 'DHT + Força', micros: {} },
    { id: 'zinco', name: 'Zinco Quelado (15–30mg)', detail: 'Cofator direto da testosterona e 5α-redutase', tag: '+15mg Zn', micros: { zinc: 15 } },
    { id: 'magnesio', name: 'Magnésio Bisglicinato / Dimalato', detail: 'Melhora sono profundo e testosterona livre', tag: '+200mg Mg', micros: { magnesium: 200 } },
    { id: 'vitd3', name: 'Vitamina D3 + K2 (2000 UI)', detail: 'Suporte endócrino quando pega pouco sol', tag: '+2000 UI', micros: { vitD: 2000 } },
    { id: 'boro', name: 'Boro (3–6mg)', detail: 'Auxilia na redução de SHBG (mais T livre)', tag: 'T Livre', micros: {} },
    { id: 'ashwagandha', name: 'Ashwagandha KSM-66 (300–600mg)', detail: 'Adaptógeno focado em reduzir cortisol', tag: 'Cortisol', micros: {} },
    { id: 'omega3', name: 'Ômega-3 EPA/DHA (2g)', detail: 'Saúde vascular e recuperação muscular', tag: 'Saúde', micros: {} },
  ];

  function toIso(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(iso, delta) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    return toIso(dt);
  }

  const todayIso = toIso(new Date());

  const defaultState = {
    profile: {
      sex: 'male',
      age: 26,
      height: 178,
      weight: 78,
      bf: 16,
      activity: 1.55,
      goal: 'recomp',
    },
    logs: {
      [todayIso]: [
        { id: 'seed-1', foodId: 'ovo-inteiro', grams: 200, status: 'eaten' },
        { id: 'seed-2', foodId: 'banana', grams: 150, status: 'eaten' },
        { id: 'seed-3', foodId: 'patinho', grams: 220, status: 'planned' },
        { id: 'seed-4', foodId: 'batata-doce', grams: 250, status: 'planned' },
        { id: 'seed-5', foodId: 'laranja', grams: 150, status: 'planned' },
      ],
    },
    dhtLogs: {},     // { [isoDate]: string[] }
    sportLogs: {},   // { [isoDate]: [{ id, type, minutes }] }
    suppLogs: {},    // { [isoDate]: string[] }
    lastDietPlan: null,
  };

  let state = loadState();
  let selectedDate = todayIso;
  let activeCatalogGroup = 'carnes';
  let pickedFood = null;
  let toastTimer = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.profile && parsed.logs) {
          return {
            ...defaultState,
            ...parsed,
            dhtLogs: parsed.dhtLogs || {},
            sportLogs: parsed.sportLogs || {},
            suppLogs: parsed.suppLogs || {},
          };
        }
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(defaultState));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function getApiKey() {
    const local = (localStorage.getItem(API_SESSION_KEY) || '').trim();
    if (local) return local;
    const sess = (sessionStorage.getItem(API_SESSION_KEY) || '').trim();
    if (sess) {
      localStorage.setItem(API_SESSION_KEY, sess);
      sessionStorage.removeItem(API_SESSION_KEY);
      return sess;
    }
    return '';
  }

  function updateAiBadge() {
    const hasKey = Boolean(getApiKey());
    document.getElementById('ai-dot').classList.toggle('online', hasKey);
    document.getElementById('ai-label').textContent = hasKey ? 'Gemini IA' : 'IA Local';
  }

  // Sport helpers
  function getDaySports(isoDate) {
    return state.sportLogs[isoDate] || [];
  }

  function getDaySportStats(isoDate) {
    const list = getDaySports(isoDate);
    let minutes = 0;
    let kcal = 0;
    let weightedMinutes = 0;
    list.forEach((s) => {
      const meta = SPORTS_CATALOG[s.type] || SPORTS_CATALOG.musculacao;
      const mins = Number(s.minutes) || 0;
      minutes += mins;
      kcal += Math.round(mins * meta.kcalPerMin);
      weightedMinutes += mins * meta.dhtWeight;
    });
    return { count: list.length, minutes, kcal, weightedMinutes };
  }

  // Supplements micronutrient contribution
  function getDaySupps(isoDate) {
    return state.suppLogs[isoDate] || [];
  }

  function sumSupplementMicros(isoDate) {
    const ids = getDaySupps(isoDate);
    const totals = { zinc: 0, magnesium: 0, vitB12: 0, iron: 0, potassium: 0, vitC: 0, vitD: 0 };
    ids.forEach((id) => {
      const s = SUPPLEMENTS_CATALOG.find((x) => x.id === id);
      if (!s || !s.micros) return;
      Object.keys(s.micros).forEach((k) => {
        totals[k] = (totals[k] || 0) + s.micros[k];
      });
    });
    return totals;
  }

  // Biometric & Target Calculations (Katch-McArdle using BF% + daily sports bonus)
  function computeTargets(profile, extraSportKcal = 0) {
    const weight = Number(profile.weight) || 75;
    const bf = Math.min(50, Math.max(5, Number(profile.bf) || 15));
    const leanMass = weight * (1 - bf / 100);
    const bmr = Math.round(370 + 21.6 * leanMass);
    const tdee = Math.round(bmr * (Number(profile.activity) || 1.55));

    const goalMult = profile.goal === 'cut' ? 0.85 : profile.goal === 'bulk' ? 1.12 : 1.0;
    const baseKcal = Math.round((tdee * goalMult) / 10) * 10;
    const kcal = baseKcal + Math.round(extraSportKcal * 0.65);

    const protein = Math.round(leanMass * 2.2);
    const fat = Math.round((kcal * 0.28) / 9);
    const carbs = Math.max(80, Math.round((kcal - protein * 4 - fat * 9) / 4));

    return { leanMass, bmr, tdee, baseKcal, kcal, protein, carbs, fat };
  }

  function calcItemNutrients(item) {
    const food = FOODS.find((f) => f.id === item.foodId);
    if (!food) return null;
    const factor = (Number(item.grams) || 0) / 100;
    const out = { food };
    Object.keys(food.per100).forEach((k) => {
      out[k] = food.per100[k] * factor;
    });
    return out;
  }

  function sumNutrients(items, extraMicros = null) {
    const totals = {
      kcal: 0, protein: 0, carbs: 0, fat: 0,
      zinc: 0, magnesium: 0, vitB12: 0, iron: 0, potassium: 0, vitC: 0, vitD: 0,
    };
    items.forEach((it) => {
      const n = calcItemNutrients(it);
      if (!n) return;
      Object.keys(totals).forEach((k) => {
        totals[k] += n[k] || 0;
      });
    });
    if (extraMicros) {
      Object.keys(extraMicros).forEach((k) => {
        totals[k] = (totals[k] || 0) + (extraMicros[k] || 0);
      });
    }
    return totals;
  }

  // Testo & DHT Support Index (0..100)
  function computeDhtScore(eatenNutrients, targets, isoDate) {
    // 1. Nutrition pillar (40 pts): Zinc (14) + Magnesium (10) + Healthy Fats (10) + B12 (6)
    const znPts = Math.min(1, eatenNutrients.zinc / 15) * 14;
    const mgPts = Math.min(1, eatenNutrients.magnesium / 420) * 10;
    const fatPts = Math.min(1, eatenNutrients.fat / Math.max(50, targets.fat)) * 10;
    const b12Pts = Math.min(1, eatenNutrients.vitB12 / 2.4) * 6;
    const nutriPts = Math.round(znPts + mgPts + fatPts + b12Pts);

    // 2. DHT Habits pillar (25 pts)
    const doneHabits = (state.dhtLogs[isoDate] || []).length;
    const habitPts = Math.round((doneHabits / DHT_HABITS.length) * 25);

    // 3. Sport / Training pillar (20 pts — 40 weighted minutes hits 20/20)
    const sportStats = getDaySportStats(isoDate);
    const sportPts = Math.round(Math.min(1, sportStats.weightedMinutes / 40) * 20);

    // 4. Optional Supplements pillar (15 pts — 3+ supplements hits 15/15)
    const suppsCount = getDaySupps(isoDate).length;
    const suppPts = Math.round(Math.min(1, suppsCount / 3) * 15);

    const total = Math.min(100, nutriPts + habitPts + sportPts + suppPts);

    let tip = 'Excelente dia de suporte para Testo e DHT!';
    if (nutriPts < 22) tip = 'Priorize proteína + zinco (carne vermelha, ovos ou fígado).';
    else if (sportPts < 10) tip = 'Um treino de força, sprint ou luta (30–45m) eleva muito o índice DHT.';
    else if (habitPts < 15) tip = 'Marque seus hábitos pró-DHT na aba "DHT & Treino" (sol, sono, eletrólitos).';

    return { total, nutriPts, habitPts, sportPts, suppPts, tip };
  }

  // Natural text quick parser
  function normalizeStr(s) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function parseNaturalFoodText(input) {
    const chunks = input
      .split(/\+|,| e /i)
      .map((c) => c.trim())
      .filter(Boolean);

    const parsed = [];
    for (const chunk of chunks) {
      const norm = normalizeStr(chunk);
      let matchedFood = null;
      let longestAlias = 0;

      for (const food of FOODS) {
        for (const alias of food.aliases) {
          const a = normalizeStr(alias);
          if (norm.includes(a) && a.length > longestAlias) {
            matchedFood = food;
            longestAlias = a.length;
          }
        }
      }

      if (!matchedFood) continue;

      let grams = matchedFood.defaultGrams;
      const gMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gramas|ml)\b/);
      const kgMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*kg\b/);
      const halfMatch = /\b(meio|meia|1\/2)\b/.test(norm);
      const numMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\b/);

      if (gMatch) {
        grams = Math.round(parseFloat(gMatch[1].replace(',', '.')));
      } else if (kgMatch) {
        grams = Math.round(parseFloat(kgMatch[1].replace(',', '.')) * 1000);
      } else if (halfMatch && matchedFood.unitGrams) {
        grams = Math.round(matchedFood.unitGrams * 0.5);
      } else if (numMatch) {
        const qty = parseFloat(numMatch[1].replace(',', '.'));
        if (matchedFood.unitGrams && qty <= 20) {
          grams = Math.round(qty * matchedFood.unitGrams);
        } else if (qty >= 20) {
          grams = Math.round(qty);
        } else {
          grams = Math.round(qty * matchedFood.defaultGrams);
        }
      }

      parsed.push({ foodId: matchedFood.id, grams: Math.max(5, grams) });
    }
    return parsed;
  }

  function addLogItems(items, status) {
    if (!state.logs[selectedDate]) state.logs[selectedDate] = [];
    items.forEach((it, idx) => {
      state.logs[selectedDate].push({
        id: `log-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        foodId: it.foodId,
        grams: it.grams,
        status,
      });
    });
    saveState();
    renderAll();
  }

  // Render Today View
  function renderToday() {
    const isToday = selectedDate === todayIso;
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    document.getElementById('day-title').textContent = isToday ? 'Hoje' : `${d}/${String(m).padStart(2, '0')}`;
    document.getElementById('day-sub').textContent = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    }).format(dt);

    const sportStats = getDaySportStats(selectedDate);
    const targets = computeTargets(state.profile, sportStats.kcal);
    const dayItems = state.logs[selectedDate] || [];
    const eatenItems = dayItems.filter((i) => i.status === 'eaten');
    const plannedItems = dayItems.filter((i) => i.status === 'planned');
    const suppMicros = sumSupplementMicros(selectedDate);

    const eaten = sumNutrients(eatenItems, suppMicros);
    const total = sumNutrients(dayItems, suppMicros);

    // DHT Score card
    const score = computeDhtScore(eaten, targets, selectedDate);
    document.getElementById('dht-score').textContent = String(score.total);
    document.getElementById('bar-dht-score').style.width = `${score.total}%`;
    document.getElementById('dht-tip').textContent = score.tip;
    document.getElementById('pillar-nutri').textContent = `Nutri ${score.nutriPts}/40`;
    document.getElementById('pillar-habits').textContent = `Hábitos ${score.habitPts}/25`;
    document.getElementById('pillar-sport').textContent = `Esporte ${score.sportPts}/20`;
    document.getElementById('pillar-supp').textContent = `Supl. ${score.suppPts}/15`;

    const pct = (v, t) => Math.min(100, t > 0 ? (v / t) * 100 : 0);

    document.getElementById('kcal-eaten').textContent = Math.round(eaten.kcal);
    document.getElementById('kcal-target').textContent = `/ ${targets.kcal} kcal`;
    document.getElementById('kcal-sub').textContent =
      sportStats.kcal > 0
        ? `Inclui +${Math.round(sportStats.kcal * 0.65)} kcal de ajuste pelos ${sportStats.minutes}min de treino`
        : 'Barra cheia = já comido · faixa suave = planejado';

    document.getElementById('bar-kcal-eaten').style.width = `${pct(eaten.kcal, targets.kcal)}%`;
    document.getElementById('bar-kcal-planned').style.width = `${pct(total.kcal, targets.kcal)}%`;

    document.getElementById('macro-protein').textContent = `${Math.round(eaten.protein)} / ${targets.protein}g`;
    document.getElementById('bar-p-eaten').style.width = `${pct(eaten.protein, targets.protein)}%`;
    document.getElementById('bar-p-planned').style.width = `${pct(total.protein, targets.protein)}%`;

    document.getElementById('macro-carbs').textContent = `${Math.round(eaten.carbs)} / ${targets.carbs}g`;
    document.getElementById('bar-c-eaten').style.width = `${pct(eaten.carbs, targets.carbs)}%`;
    document.getElementById('bar-c-planned').style.width = `${pct(total.carbs, targets.carbs)}%`;

    document.getElementById('macro-fat').textContent = `${Math.round(eaten.fat)} / ${targets.fat}g`;
    document.getElementById('bar-f-eaten').style.width = `${pct(eaten.fat, targets.fat)}%`;
    document.getElementById('bar-f-planned').style.width = `${pct(total.fat, targets.fat)}%`;

    // Micronutrients grid
    const microsEl = document.getElementById('micros-grid');
    microsEl.innerHTML = '';
    let lowestMicro = null;
    let lowestRatio = 2;

    MICRO_TARGETS.forEach((mDef) => {
      const eatenVal = eaten[mDef.key];
      const totalVal = total[mDef.key];
      const ratioEaten = eatenVal / mDef.target;
      const ratioTotal = totalVal / mDef.target;

      if (ratioTotal < lowestRatio) {
        lowestRatio = ratioTotal;
        lowestMicro = mDef;
      }

      const fmt = (v) => (mDef.target < 20 ? v.toFixed(1) : Math.round(v));
      const card = document.createElement('div');
      card.className = 'micro-card';
      card.innerHTML = `
        <div class="micro-top">
          <span class="micro-name">${mDef.label}</span>
          <span class="micro-val mono">${fmt(eatenVal)} / ${mDef.target}${mDef.unit}</span>
        </div>
        <div class="dual-bar">
          <div class="bar-planned" style="width:${Math.min(100, ratioTotal * 100)}%"></div>
          <div class="bar-eaten ${ratioEaten >= 1 ? 'c-green' : 'c-amber'}" style="width:${Math.min(100, ratioEaten * 100)}%"></div>
        </div>
        <div class="micro-pct ${ratioEaten >= 1 ? 'hit' : ''}">
          ${ratioEaten >= 1 ? 'Meta batida' : `${Math.round(ratioEaten * 100)}% comido · ${Math.round(ratioTotal * 100)}% com plano`}
        </div>
      `;
      microsEl.appendChild(card);
    });

    const microTipEl = document.getElementById('micro-tip');
    if (lowestMicro && lowestRatio < 0.85) {
      microTipEl.textContent = `Foco agora: ${lowestMicro.label} está baixo — considere adicionar ${lowestMicro.hint}.`;
    } else {
      microTipEl.textContent = 'Excelente cobertura de micronutrientes no plano de hoje!';
    }

    renderLogList('planned-list', 'planned-count', plannedItems, true);
    renderLogList('eaten-list', 'eaten-count', eatenItems, false);
  }

  function renderLogList(listId, countId, items, isPlanned) {
    const ul = document.getElementById(listId);
    document.getElementById(countId).textContent = String(items.length);
    ul.innerHTML = '';

    if (items.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-msg';
      li.textContent = isPlanned
        ? 'Nada planejado ainda. Use o campo acima ou "Dieta IA".'
        : 'Nenhum alimento marcado como comido ainda.';
      ul.appendChild(li);
      return;
    }

    items.forEach((item) => {
      const calc = calcItemNutrients(item);
      if (!calc) return;
      const li = document.createElement('li');
      li.className = 'log-item';

      const unitHint = calc.food.unitGrams
        ? `${item.grams}g (~${(item.grams / calc.food.unitGrams).toFixed(1).replace('.0', '')} ${calc.food.unitName})`
        : `${item.grams}g`;

      li.innerHTML = `
        <div class="log-main">
          <div class="log-title">${calc.food.name.split(' (')[0]} · <span class="mono">${unitHint}</span></div>
          <div class="log-meta mono">
            ${Math.round(calc.kcal)} kcal · P ${Math.round(calc.protein)}g · Zn ${calc.zinc.toFixed(1)}mg · Mg ${Math.round(calc.magnesium)}mg
          </div>
        </div>
        <div class="log-actions"></div>
      `;

      const actions = li.querySelector('.log-actions');
      if (isPlanned) {
        const eatBtn = document.createElement('button');
        eatBtn.type = 'button';
        eatBtn.className = 'btn-check-eat';
        eatBtn.textContent = '✓ Comi';
        eatBtn.addEventListener('click', () => {
          item.status = 'eaten';
          saveState();
          renderAll();
          showToast('Marcado como comido!');
        });
        actions.appendChild(eatBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-del';
      delBtn.title = 'Remover';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        state.logs[selectedDate] = (state.logs[selectedDate] || []).filter((x) => x.id !== item.id);
        saveState();
        renderAll();
      });
      actions.appendChild(delBtn);

      ul.appendChild(li);
    });
  }

  // Render Protocol View (DHT Habits + Sports + Optional Supplements)
  function renderProtocol() {
    // 1. DHT Habits
    const doneHabits = state.dhtLogs[selectedDate] || [];
    document.getElementById('dht-habits-count').textContent = `${doneHabits.length}/${DHT_HABITS.length}`;
    const habitsEl = document.getElementById('dht-habits-list');
    habitsEl.innerHTML = '';

    DHT_HABITS.forEach((h) => {
      const done = doneHabits.includes(h.id);
      const li = document.createElement('li');
      li.className = `proto-item ${done ? 'is-done' : ''}`;
      li.innerHTML = `
        <span class="proto-check">${done ? '✓' : ''}</span>
        <div class="proto-info">
          <div class="proto-title">${h.name}</div>
          <div class="proto-sub">${h.detail}</div>
        </div>
        <span class="proto-tag">${h.tag}</span>
      `;
      li.addEventListener('click', () => {
        const cur = new Set(state.dhtLogs[selectedDate] || []);
        if (cur.has(h.id)) cur.delete(h.id);
        else cur.add(h.id);
        state.dhtLogs[selectedDate] = Array.from(cur);
        saveState();
        renderAll();
      });
      habitsEl.appendChild(li);
    });

    // 2. Sports Log
    const sports = getDaySports(selectedDate);
    const stats = getDaySportStats(selectedDate);
    document.getElementById('sport-summary').textContent =
      stats.count > 0
        ? `Hoje: ${stats.minutes} min · ~${stats.kcal} kcal gastas`
        : 'Registre o esporte e a duração para somar no gasto e no índice DHT';

    const sportListEl = document.getElementById('sport-log-list');
    sportListEl.innerHTML = '';
    if (sports.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-msg';
      li.textContent = 'Nenhum treino registrado para este dia.';
      sportListEl.appendChild(li);
    } else {
      sports.forEach((s) => {
        const meta = SPORTS_CATALOG[s.type] || SPORTS_CATALOG.musculacao;
        const estKcal = Math.round((Number(s.minutes) || 0) * meta.kcalPerMin);
        const li = document.createElement('li');
        li.className = 'log-item';
        li.innerHTML = `
          <div class="log-main">
            <div class="log-title">${meta.label} · <span class="mono">${s.minutes} min</span></div>
            <div class="log-meta mono">~${estKcal} kcal · ${meta.badge}</div>
          </div>
          <button type="button" class="btn-del" title="Remover">×</button>
        `;
        li.querySelector('.btn-del').addEventListener('click', () => {
          state.sportLogs[selectedDate] = getDaySports(selectedDate).filter((x) => x.id !== s.id);
          saveState();
          renderAll();
        });
        sportListEl.appendChild(li);
      });
    }

    // 3. Optional Supplements
    const doneSupps = getDaySupps(selectedDate);
    document.getElementById('supp-count').textContent = String(doneSupps.length);
    const suppEl = document.getElementById('supp-list');
    suppEl.innerHTML = '';

    SUPPLEMENTS_CATALOG.forEach((s) => {
      const done = doneSupps.includes(s.id);
      const li = document.createElement('li');
      li.className = `proto-item ${done ? 'is-done' : ''}`;
      li.innerHTML = `
        <span class="proto-check">${done ? '✓' : ''}</span>
        <div class="proto-info">
          <div class="proto-title">${s.name}</div>
          <div class="proto-sub">${s.detail}</div>
        </div>
        <span class="proto-tag">${s.tag}</span>
      `;
      li.addEventListener('click', () => {
        const cur = new Set(getDaySupps(selectedDate));
        if (cur.has(s.id)) cur.delete(s.id);
        else cur.add(s.id);
        state.suppLogs[selectedDate] = Array.from(cur);
        saveState();
        renderAll();
      });
      suppEl.appendChild(li);
    });
  }

  // Render Profile
  function renderProfile() {
    const p = state.profile;
    document.getElementById('prof-age').value = p.age;
    document.getElementById('prof-height').value = p.height;
    document.getElementById('prof-weight').value = p.weight;
    document.getElementById('prof-bf').value = p.bf;
    document.getElementById('prof-activity').value = String(p.activity);
    document.getElementById('prof-goal').value = p.goal;

    const sportStats = getDaySportStats(selectedDate);
    const t = computeTargets(p, sportStats.kcal);
    document.getElementById('bio-stats').innerHTML = `
      <div class="bio-box"><span>Massa magra est.</span><strong class="mono">${t.leanMass.toFixed(1)} kg</strong></div>
      <div class="bio-box"><span>TMB (Katch-McArdle)</span><strong class="mono">${t.bmr} kcal</strong></div>
      <div class="bio-box"><span>Gasto base (GET)</span><strong class="mono">${t.tdee} kcal</strong></div>
      <div class="bio-box"><span>Meta hoje</span><strong class="mono">${t.kcal} kcal</strong></div>
    `;

    const goalLabels = { cut: 'Secar gordura', recomp: 'Recomposição & Virilidade', bulk: 'Ganhar massa limpa' };
    document.getElementById('diet-profile-summary').textContent =
      `Masculino · ${p.age}a · ${p.weight}kg (${p.bf}% BF) · Meta: ${t.kcal} kcal (${goalLabels[p.goal]})`;
  }

  // Diet Generator
  function buildLocalDietPlan() {
    const sportStats = getDaySportStats(selectedDate);
    const t = computeTargets(state.profile, sportStats.kcal);
    const scale = Math.min(1.5, Math.max(0.7, t.kcal / 2350));
    const round10 = (v) => Math.max(30, Math.round((v * scale) / 10) * 10);
    const eggGrams = Math.max(150, Math.round((200 * scale) / 50) * 50);

    return {
      source: 'local',
      note: 'Plano calibrado para sua meta calórica com foco em virilidade, DHT e testosterona: zinco (carne vermelha), gorduras naturais (ovos), magnésio e potássio (tubérculos e frutas).',
      meals: [
        {
          name: 'Refeição 1 — Manhã / Quebra de jejum',
          items: [
            { foodId: 'ovo-inteiro', grams: eggGrams },
            { foodId: 'banana', grams: round10(150) },
            { foodId: 'laranja', grams: 150 },
          ],
        },
        {
          name: 'Refeição 2 — Almoço Ancestral',
          items: [
            { foodId: 'patinho', grams: round10(220) },
            { foodId: 'batata-doce', grams: round10(250) },
            { foodId: 'abacate', grams: round10(100) },
          ],
        },
        {
          name: 'Refeição 3 — Pré/Pós-treino (Frutas)',
          items: [
            { foodId: 'manga', grams: round10(180) },
            { foodId: 'castanha-para', grams: 15 },
          ],
        },
        {
          name: 'Refeição 4 — Jantar Hormonal',
          items: [
            { foodId: 'contrafile', grams: round10(200) },
            { foodId: 'mandioca', grams: round10(200) },
            { foodId: 'abacaxi', grams: 150 },
          ],
        },
      ],
    };
  }

  async function callGeminiEndpoint(url, body) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      let detail = `HTTP ${resp.status}`;
      try {
        const errJson = await resp.json();
        if (errJson?.error?.message) detail = `${resp.status}: ${errJson.error.message}`;
      } catch (_) {}
      const err = new Error(detail);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  }

  function calibrateMealsToTarget(meals, targetKcal) {
    const flat = meals.flatMap((m) => m.items);
    const currentKcal = sumNutrients(flat).kcal;
    if (!currentKcal || !targetKcal) return meals;
    const ratio = targetKcal / currentKcal;
    if (ratio >= 0.92 && ratio <= 1.08) return meals;
    return meals.map((m) => ({
      ...m,
      items: m.items.map((it) => {
        const food = FOODS.find((f) => f.id === it.foodId);
        const step = food && food.unitGrams ? food.unitGrams : 10;
        const scaled = Math.max(step, Math.round((it.grams * ratio) / step) * step);
        return { ...it, grams: scaled };
      }),
    }));
  }

  async function generateDietWithGemini(apiKey) {
    const p = state.profile;
    const sportStats = getDaySportStats(selectedDate);
    const t = computeTargets(p, sportStats.kcal);
    const catalogIds = FOODS.map((f) => `${f.id} (${f.name})`).join(', ');
    const sportInfo = sportStats.minutes > 0 ? `Treinos de hoje: ${sportStats.minutes} min (~${sportStats.kcal} kcal).` : 'Sem treino registrado hoje.';

    const prompt = `Monte uma dieta diária de 3 a 4 refeições para um homem (${p.age} anos, ${p.height}cm, ${p.weight}kg, ${p.bf}% BF). ${sportInfo}
Meta aproximada: ${t.kcal} kcal, ${t.protein}g proteína, ${t.carbs}g carboidratos, ${t.fat}g gorduras.
Priorize carnes, ovos, frutas e tubérculos para virilidade, saúde e suporte natural à testosterona e DHT (Zinco, Magnésio, B12, gorduras naturais e potássio).
Use APENAS foodIds desta lista: ${catalogIds}.
Responda APENAS com JSON válido no formato: {"note":"...","meals":[{"name":"...","items":[{"foodId":"...","grams":200}]}]}`;

    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    };

    const studioModels = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
    let data = null;
    let lastErr = null;

    for (const model of studioModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        data = await callGeminiEndpoint(url, payload);
        break;
      } catch (err) {
        lastErr = err;
        if (err.status !== 404 && err.status !== 503 && err.status !== 429) {
          break;
        }
      }
    }

    if (!data) throw lastErr || new Error('Falha na conexão com Gemini');

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const validIds = new Set(FOODS.map((f) => f.id));

    const rawMeals = (parsed.meals || []).map((m) => ({
      name: m.name || 'Refeição',
      items: (m.items || []).filter((it) => validIds.has(it.foodId) && Number(it.grams) > 0),
    })).filter((m) => m.items.length > 0);

    if (rawMeals.length === 0) throw new Error('A IA não retornou alimentos válidos do catálogo');

    const meals = calibrateMealsToTarget(rawMeals, t.kcal);

    return {
      source: 'gemini',
      note: parsed.note || 'Plano montado com Gemini IA e calibrado para sua meta.',
      meals,
    };
  }

  function renderDietPlan() {
    const container = document.getElementById('diet-result-container');
    const applyBtn = document.getElementById('apply-diet-btn');
    const plan = state.lastDietPlan;
    container.innerHTML = '';

    if (!plan) {
      applyBtn.classList.add('hidden');
      return;
    }

    applyBtn.classList.remove('hidden');
    const flatItems = plan.meals.flatMap((m) => m.items);
    const totals = sumNutrients(flatItems);

    const summaryCard = document.createElement('div');
    summaryCard.className = 'meal-card';
    summaryCard.innerHTML = `
      <div class="meal-head">
        <h3 class="meal-title">Resumo do Plano (${plan.source === 'gemini' ? 'Gemini IA' : 'Motor Local'})</h3>
        <span class="mono" style="font-size:12px;">${Math.round(totals.kcal)} kcal</span>
      </div>
      <p class="body-text" style="margin-bottom:8px;">${plan.note || ''}</p>
      <div class="log-meta mono">
        Proteína ${Math.round(totals.protein)}g · Carbo ${Math.round(totals.carbs)}g · Gordura ${Math.round(totals.fat)}g · Zinco ${totals.zinc.toFixed(1)}mg · Magnésio ${Math.round(totals.magnesium)}mg
      </div>
    `;
    container.appendChild(summaryCard);

    plan.meals.forEach((meal) => {
      const mealTotals = sumNutrients(meal.items);
      const card = document.createElement('div');
      card.className = 'meal-card';
      const rows = meal.items
        .map((it) => {
          const f = FOODS.find((x) => x.id === it.foodId);
          if (!f) return '';
          return `<li><strong>${Math.round(it.grams)}g</strong> de ${f.name.split(' (')[0]}</li>`;
        })
        .join('');
      card.innerHTML = `
        <div class="meal-head">
          <h3 class="meal-title">${meal.name}</h3>
          <span class="mono" style="font-size:12px;color:var(--text-muted);">${Math.round(mealTotals.kcal)} kcal</span>
        </div>
        <ul class="meal-items">${rows}</ul>
      `;
      container.appendChild(card);
    });
  }

  // Catalog Sheet
  function renderCatalog() {
    const listEl = document.getElementById('catalog-list');
    listEl.innerHTML = '';
    FOODS.filter((f) => f.group === activeCatalogGroup).forEach((food) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `catalog-item ${pickedFood && pickedFood.id === food.id ? 'is-selected' : ''}`;
      btn.innerHTML = `
        <span>${food.name}</span>
        <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${food.per100.kcal} kcal/100g</span>
      `;
      btn.addEventListener('click', () => {
        pickedFood = food;
        renderCatalog();
        renderPortionPicker(food);
      });
      listEl.appendChild(btn);
    });
  }

  function renderPortionPicker(food) {
    const box = document.getElementById('portion-picker');
    box.classList.remove('hidden');
    document.getElementById('picked-food-name').textContent = food.name.split(' (')[0];

    const input = document.getElementById('custom-grams-input');
    input.value = food.defaultGrams;

    const updatePreview = () => {
      const g = Number(input.value) || 0;
      const kcal = Math.round((food.per100.kcal * g) / 100);
      const zn = ((food.per100.zinc * g) / 100).toFixed(1);
      document.getElementById('picked-food-preview').textContent = `${kcal} kcal · Zn ${zn}mg`;
    };
    input.oninput = updatePreview;
    updatePreview();

    const chips = document.getElementById('quick-grams-row');
    chips.innerHTML = '';
    food.quickGrams.forEach((g) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `gram-chip ${g === food.defaultGrams ? 'active' : ''}`;
      const qtyLabel = (q) => (q === 0.5 ? '½' : q === 1.5 ? '1½' : String(q));
      const unitMetric = food.id === 'cafe-preto' ? 'ml' : 'g';
      chip.textContent = food.unitGrams
        ? `${qtyLabel(g / food.unitGrams)} ${food.unitName} (${g}${unitMetric})`
        : `${g}g`;
      chip.addEventListener('click', () => {
        input.value = g;
        chips.querySelectorAll('.gram-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        updatePreview();
      });
      chips.appendChild(chip);
    });
  }

  function closeCatalog() {
    document.getElementById('catalog-backdrop').classList.add('hidden');
    pickedFood = null;
    document.getElementById('portion-picker').classList.add('hidden');
  }

  // Navigation Events
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
    });
  });

  document.getElementById('prev-day-btn').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, -1);
    renderAll();
  });
  document.getElementById('next-day-btn').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, 1);
    renderAll();
  });

  // Sport Form Events
  document.querySelectorAll('#sport-quick-mins .gram-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('sport-minutes').value = chip.dataset.min;
      document.querySelectorAll('#sport-quick-mins .gram-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
    });
  });

  document.getElementById('sport-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const type = document.getElementById('sport-type').value;
    const minutes = Math.max(5, Number(document.getElementById('sport-minutes').value) || 30);
    if (!state.sportLogs[selectedDate]) state.sportLogs[selectedDate] = [];
    state.sportLogs[selectedDate].push({
      id: `sp-${Date.now()}`,
      type,
      minutes,
    });
    saveState();
    renderAll();
    showToast('Treino registrado!');
  });

  function submitQuickText(status) {
    const input = document.getElementById('quick-text-input');
    const text = input.value.trim();
    if (!text) return;
    const items = parseNaturalFoodText(text);
    if (items.length === 0) {
      showToast('Alimento não reconhecido — use o botão Catálogo');
      return;
    }
    addLogItems(items, status);
    input.value = '';
    showToast(`${items.length} item(ns) adicionado(s)!`);
  }

  document.getElementById('quick-text-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitQuickText('eaten');
  });
  document.getElementById('quick-plan-btn').addEventListener('click', () => submitQuickText('planned'));

  document.getElementById('open-catalog-btn').addEventListener('click', () => {
    document.getElementById('catalog-backdrop').classList.remove('hidden');
    renderCatalog();
  });
  document.getElementById('catalog-close').addEventListener('click', closeCatalog);
  document.getElementById('catalog-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'catalog-backdrop') closeCatalog();
  });

  document.querySelectorAll('.group-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeCatalogGroup = tab.dataset.group;
      document.querySelectorAll('.group-tab').forEach((t) => t.classList.toggle('active', t === tab));
      renderCatalog();
    });
  });

  document.getElementById('add-as-eaten-btn').addEventListener('click', () => {
    if (!pickedFood) return;
    const grams = Math.max(5, Number(document.getElementById('custom-grams-input').value) || pickedFood.defaultGrams);
    addLogItems([{ foodId: pickedFood.id, grams }], 'eaten');
    closeCatalog();
    showToast('Adicionado em Já comi!');
  });
  document.getElementById('add-as-planned-btn').addEventListener('click', () => {
    if (!pickedFood) return;
    const grams = Math.max(5, Number(document.getElementById('custom-grams-input').value) || pickedFood.defaultGrams);
    addLogItems([{ foodId: pickedFood.id, grams }], 'planned');
    closeCatalog();
    showToast('Adicionado em Vou comer!');
  });

  // Profile form
  document.getElementById('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.profile = {
      sex: 'male',
      age: Number(document.getElementById('prof-age').value),
      height: Number(document.getElementById('prof-height').value),
      weight: Number(document.getElementById('prof-weight').value),
      bf: Number(document.getElementById('prof-bf').value),
      activity: Number(document.getElementById('prof-activity').value),
      goal: document.getElementById('prof-goal').value,
    };
    saveState();
    renderAll();
    showToast('Perfil e metas atualizados!');
  });

  // Generate Diet
  document.getElementById('generate-diet-btn').addEventListener('click', async () => {
    const loading = document.getElementById('diet-loading');
    loading.classList.remove('hidden');
    const key = getApiKey();
    try {
      state.lastDietPlan = key ? await generateDietWithGemini(key) : buildLocalDietPlan();
    } catch (err) {
      const reason = err && err.message ? err.message.slice(0, 90) : 'erro de conexão';
      state.lastDietPlan = buildLocalDietPlan();
      state.lastDietPlan.note = `Aviso Gemini (${reason}). Usando motor local calibrado para sua meta.`;
      showToast(`Gemini: ${reason}`);
    } finally {
      loading.classList.add('hidden');
      saveState();
      renderDietPlan();
    }
  });

  document.getElementById('apply-diet-btn').addEventListener('click', () => {
    if (!state.lastDietPlan) return;
    const flat = state.lastDietPlan.meals.flatMap((m) => m.items);
    addLogItems(flat, 'planned');
    showToast('Plano aplicado no "Vou comer" de hoje!');
    document.querySelector('.nav-btn[data-view="today"]').click();
  });

  // API Modal
  document.getElementById('open-api-btn').addEventListener('click', () => {
    document.getElementById('api-key-input').value = getApiKey();
    document.getElementById('api-backdrop').classList.remove('hidden');
  });
  document.getElementById('api-close').addEventListener('click', () => {
    document.getElementById('api-backdrop').classList.add('hidden');
  });
  document.getElementById('api-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const k = document.getElementById('api-key-input').value.trim();
    if (k) localStorage.setItem(API_SESSION_KEY, k);
    else localStorage.removeItem(API_SESSION_KEY);
    sessionStorage.removeItem(API_SESSION_KEY);
    updateAiBadge();
    document.getElementById('api-backdrop').classList.add('hidden');
    showToast(k ? 'Gemini IA salvo no dispositivo!' : 'Modo Local ativado');
  });
  document.getElementById('api-clear-btn').addEventListener('click', () => {
    localStorage.removeItem(API_SESSION_KEY);
    sessionStorage.removeItem(API_SESSION_KEY);
    updateAiBadge();
    document.getElementById('api-backdrop').classList.add('hidden');
    showToast('Chave removida — Modo Local');
  });

  // Theme
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
  }
  document.getElementById('theme-btn').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
  });

  // Backup
  document.getElementById('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forja-dieta-backup-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exportado!');
  });

  document.getElementById('import-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.profile || !parsed.logs) throw new Error();
        state = {
          ...defaultState,
          ...parsed,
          dhtLogs: parsed.dhtLogs || {},
          sportLogs: parsed.sportLogs || {},
          suppLogs: parsed.suppLogs || {},
        };
        saveState();
        renderAll();
        showToast('Backup restaurado!');
      } catch (_) {
        showToast('Arquivo inválido');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  function renderAll() {
    renderToday();
    renderProtocol();
    renderProfile();
    renderDietPlan();
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  initTheme();
  updateAiBadge();
  renderAll();
})();
