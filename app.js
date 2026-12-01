(() => {
  const FOODS = window.FORJA_FOODS || [];
  const STORAGE_KEY = 'forja_dieta_state_v1';
  const THEME_KEY = 'forja_dieta_theme_v1';
  const API_SESSION_KEY = 'forja_gemini_key';

  // Daily micronutrient reference targets (adult male vitality focus)
  const MICRO_TARGETS = [
    { key: 'zinc', label: 'Zinco', unit: 'mg', target: 15, hint: 'carne vermelha ou fígado' },
    { key: 'magnesium', label: 'Magnésio', unit: 'mg', target: 420, hint: 'abacate, banana ou castanha-do-pará' },
    { key: 'vitB12', label: 'Vitamina B12', unit: 'µg', target: 2.4, hint: 'ovos, carne bovina ou fígado' },
    { key: 'iron', label: 'Ferro', unit: 'mg', target: 10, hint: 'patinho, fígado ou ovos' },
    { key: 'potassium', label: 'Potássio', unit: 'mg', target: 3400, hint: 'batata-doce, inhame, banana ou abacate' },
    { key: 'vitC', label: 'Vitamina C', unit: 'mg', target: 90, hint: 'laranja, mamão, morango ou abacaxi' },
    { key: 'vitD', label: 'Vitamina D', unit: 'UI', target: 600, hint: 'salmão, sardinha, ovos (+ sol diário)' },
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
      sex: 'male', // ready for 'female' in future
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
        if (parsed && parsed.profile && parsed.logs) return parsed;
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
    return (sessionStorage.getItem(API_SESSION_KEY) || '').trim();
  }

  function updateAiBadge() {
    const hasKey = Boolean(getApiKey());
    document.getElementById('ai-dot').classList.toggle('online', hasKey);
    document.getElementById('ai-label').textContent = hasKey ? 'Gemini IA' : 'IA Local';
  }

  // Biometric & Target Calculations (Katch-McArdle using BF%)
  function computeTargets(profile) {
    const weight = Number(profile.weight) || 75;
    const bf = Math.min(50, Math.max(5, Number(profile.bf) || 15));
    const leanMass = weight * (1 - bf / 100);
    const bmr = Math.round(370 + 21.6 * leanMass);
    const tdee = Math.round(bmr * (Number(profile.activity) || 1.55));

    const goalMult = profile.goal === 'cut' ? 0.85 : profile.goal === 'bulk' ? 1.12 : 1.0;
    const kcal = Math.round((tdee * goalMult) / 10) * 10;

    // Protein: ~2.1g per kg lean mass; Fat: ~28% kcal (essential for testosterone); Carbs: rest
    const protein = Math.round(leanMass * 2.2);
    const fat = Math.round((kcal * 0.28) / 9);
    const carbs = Math.max(80, Math.round((kcal - protein * 4 - fat * 9) / 4));

    return { leanMass, bmr, tdee, kcal, protein, carbs, fat };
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

  function sumNutrients(items) {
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
    return totals;
  }

  // Natural text quick parser ("200g patinho + 3 ovos + 2 bananas")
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
      const numMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\b/);

      if (gMatch) {
        grams = Math.round(parseFloat(gMatch[1].replace(',', '.')));
      } else if (kgMatch) {
        grams = Math.round(parseFloat(kgMatch[1].replace(',', '.')) * 1000);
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

    const targets = computeTargets(state.profile);
    const dayItems = state.logs[selectedDate] || [];
    const eatenItems = dayItems.filter((i) => i.status === 'eaten');
    const plannedItems = dayItems.filter((i) => i.status === 'planned');

    const eaten = sumNutrients(eatenItems);
    const total = sumNutrients(dayItems);

    const pct = (v, t) => Math.min(100, t > 0 ? (v / t) * 100 : 0);

    document.getElementById('kcal-eaten').textContent = Math.round(eaten.kcal);
    document.getElementById('kcal-target').textContent = `/ ${targets.kcal} kcal`;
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

    // Lists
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
          renderToday();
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
        renderToday();
      });
      actions.appendChild(delBtn);

      ul.appendChild(li);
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

    const t = computeTargets(p);
    document.getElementById('bio-stats').innerHTML = `
      <div class="bio-box"><span>Massa magra est.</span><strong class="mono">${t.leanMass.toFixed(1)} kg</strong></div>
      <div class="bio-box"><span>TMB (Katch-McArdle)</span><strong class="mono">${t.bmr} kcal</strong></div>
      <div class="bio-box"><span>Gasto total (GET)</span><strong class="mono">${t.tdee} kcal</strong></div>
      <div class="bio-box"><span>Meta diária</span><strong class="mono">${t.kcal} kcal</strong></div>
    `;

    const goalLabels = { cut: 'Secar gordura', recomp: 'Recomposição & Vitalidade', bulk: 'Ganhar massa limpa' };
    document.getElementById('diet-profile-summary').textContent =
      `Masculino · ${p.age}a · ${p.weight}kg (${p.bf}% BF) · Meta: ${t.kcal} kcal (${goalLabels[p.goal]})`;
  }

  // Diet Generator (Local Smart + Gemini 2.5 Flash Structured Output)
  function buildLocalDietPlan() {
    const t = computeTargets(state.profile);
    const scale = Math.min(1.45, Math.max(0.7, t.kcal / 2350));
    const round10 = (v) => Math.max(30, Math.round((v * scale) / 10) * 10);
    const eggGrams = Math.max(150, Math.round((200 * scale) / 50) * 50);

    return {
      source: 'local',
      note: 'Plano calibrado para sua meta calórica com foco em zinco (carne vermelha/fígado), colesterol bom (ovos), magnésio e potássio (tubérculos e frutas).',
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

  async function callGeminiEndpoint(url, apiKey, body) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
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

  async function generateDietWithGemini(apiKey) {
    const p = state.profile;
    const t = computeTargets(p);
    const catalogIds = FOODS.map((f) => `${f.id} (${f.name})`).join(', ');

    const prompt = `Monte uma dieta diária de 3 a 4 refeições para um homem (${p.age} anos, ${p.height}cm, ${p.weight}kg, ${p.bf}% BF) com meta aproximada de ${t.kcal} kcal, ${t.protein}g proteína, ${t.carbs}g carboidratos, ${t.fat}g gorduras, priorizando carnes, ovos, frutas e tubérculos para vitalidade, energia e suporte natural à testosterona (Zinco, Magnésio, B12, Potássio).
Use APENAS foodIds desta lista: ${catalogIds}.
Responda APENAS com JSON válido no formato: {"note":"...","meals":[{"name":"...","items":[{"foodId":"...","grams":200}]}]}`;

    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    };

    const studioModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    let data = null;
    let studioErr = null;

    for (const model of studioModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        data = await callGeminiEndpoint(url, apiKey, payload);
        break;
      } catch (err) {
        studioErr = err;
        // Only try next model if model not found or unavailable
        if (err.status !== 404 && err.status !== 503 && err.status !== 429) {
          break;
        }
      }
    }

    // Only try Vertex AI Express if Studio rejected auth (401/403) with an AQ. key
    if (!data && apiKey.startsWith('AQ.') && studioErr && (studioErr.status === 401 || studioErr.status === 403)) {
      const vertexUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        data = await callGeminiEndpoint(vertexUrl, apiKey, payload);
      } catch (vertexErr) {
        // Keep the more informative error (avoid hiding Studio error behind Vertex disabled error)
        if (!String(vertexErr.message || '').includes('has not been used in project')) {
          studioErr = vertexErr;
        }
      }
    }

    if (!data) {
      throw studioErr || new Error('Falha na conexão com Gemini');
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const validIds = new Set(FOODS.map((f) => f.id));

    const meals = (parsed.meals || []).map((m) => ({
      name: m.name || 'Refeição',
      items: (m.items || []).filter((it) => validIds.has(it.foodId) && Number(it.grams) > 0),
    })).filter((m) => m.items.length > 0);

    if (meals.length === 0) {
      throw new Error('A IA não retornou alimentos válidos do catálogo');
    }

    return {
      source: 'gemini',
      note: parsed.note || 'Plano montado com Gemini 2.5 Flash.',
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
      chip.textContent = food.unitGrams ? `${g / food.unitGrams} ${food.unitName} (${g}g)` : `${g}g`;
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

  // Events
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
    });
  });

  document.getElementById('prev-day-btn').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, -1);
    renderToday();
  });
  document.getElementById('next-day-btn').addEventListener('click', () => {
    selectedDate = addDays(selectedDate, 1);
    renderToday();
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
    if (k) sessionStorage.setItem(API_SESSION_KEY, k);
    else sessionStorage.removeItem(API_SESSION_KEY);
    updateAiBadge();
    document.getElementById('api-backdrop').classList.add('hidden');
    showToast(k ? 'Gemini IA conectado!' : 'Modo Local ativado');
  });
  document.getElementById('api-clear-btn').addEventListener('click', () => {
    sessionStorage.removeItem(API_SESSION_KEY);
    updateAiBadge();
    document.getElementById('api-backdrop').classList.add('hidden');
    showToast('Voltou para Modo Local');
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
        state = parsed;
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
