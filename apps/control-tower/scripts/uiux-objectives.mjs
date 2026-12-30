/**
 * Medición de los objetivos del §20 del análisis UI/UX (fase 11 del plan). Lo llama `uiux-validate.mjs`.
 *
 * Cada objetivo se mide como lo haría la owner: con clics y teclas reales en un navegador, contando las
 * interacciones y el tiempo desde que la página carga hasta que lo buscado está a la vista. Los tiempos son de una
 * máquina, no de una persona: miden lo que tarda la interfaz en dejarlo a la vista, que es el suelo del tiempo
 * humano. Lo que el ojo tarda en encontrarlo se aproxima con «está sin scroll y es lo primero de su bloque».
 *
 * Necesita una organización con estos datos (los siembra la prueba, nunca los de la owner): una tarea vencida y
 * otra de hoy, una colaboración, un documento «Contrato marco…», una integración en ERROR, un cliente que viene de
 * Twenty, una factura sin cobrar y una tarea personal sin fecha («Tarea para borrar»).
 */
const NAV = 'nav[aria-label="Navegación principal"]';

async function timed(fn) {
  const t0 = Date.now();
  const r = await fn();
  return { ms: Date.now() - t0, ...r };
}

export async function measure(browser, { BASE, context }) {
  const ctx = await context(browser);
  const page = await ctx.newPage();
  const out = [];
  const add = (name, target, measured, ok, detail) =>
    out.push({ name, target, measured, ok, detail });
  const go = (path) => page.goto(BASE + path, { waitUntil: 'domcontentloaded' });

  // 1 · Identificar el trabajo de hoy (< 5 s): el bloque «Trabajo de hoy» y su primera tarea, sin scroll.
  try {
    const r = await timed(async () => {
      await go('/');
      const block = page.locator('#hoy');
      await block.waitFor();
      const box = await block.boundingBox();
      const first = await block.locator('li').first().boundingBox();
      return { aboveFold: !!box && !!first && first.y + first.height <= 821 };
    });
    add(
      'Identificar el trabajo de hoy',
      '< 5 s',
      `${(r.ms / 1000).toFixed(1)} s · primera tarea sin scroll: ${r.aboveFold ? 'sí' : 'no'}`,
      r.ms < 5000 && r.aboveFold,
    );
  } catch (e) {
    add('Identificar el trabajo de hoy', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 2 · Crear una tarea rápida (< 10 s): escribir el título en Tareas y Enter; cuenta hasta que sale en la lista.
  try {
    await go('/tasks');
    const input = page.getByRole('textbox', { name: 'Nueva tarea rápida' });
    await input.waitFor();
    const r = await timed(async () => {
      await input.click();
      await input.fill('Llamar a la gestoría');
      await input.press('Enter');
      await page
        .getByRole('link', { name: 'Llamar a la gestoría' })
        .first()
        .waitFor({ timeout: 10000 });
      return {};
    });
    add(
      'Crear una tarea rápida',
      '< 10 s',
      `${(r.ms / 1000).toFixed(1)} s de la interfaz · 1 campo + Enter`,
      r.ms < 10000,
    );
  } catch (e) {
    add('Crear una tarea rápida', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 3 · Acceder a cualquier subsección (≤ 2 clics desde el menú): abrir la sección con su flecha y pulsar.
  try {
    await go('/');
    const toggles = page.locator(`${NAV} button[aria-expanded]`);
    await toggles.first().waitFor();
    const n = await toggles.count();
    let reached = 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const tg = toggles.nth(i);
      const li = tg.locator('xpath=ancestor::li[1]');
      if ((await tg.getAttribute('aria-expanded')) !== 'true') await tg.click(); // clic 1
      const kids = li.locator('ul a[href]');
      const k = await kids.count();
      total += k;
      for (let j = 0; j < k; j++) if (await kids.nth(j).isVisible()) reached++; // clic 2 = el enlace, a la vista
      await tg.click(); // se deja como estaba
    }
    add(
      'Acceder a cualquier subsección',
      '≤ 2 clics desde el menú',
      `${reached}/${total} subpáginas a 2 clics (flecha + enlace)`,
      total > 0 && reached === total,
    );
  } catch (e) {
    add('Acceder a cualquier subsección', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 4 · Encontrar un documento conocido (< 10 s): ⌘K, parte del nombre, Enter → explorador con el documento.
  try {
    await go('/');
    await page.locator(`${NAV} button[aria-label="Buscar…"]`).waitFor();
    const r = await timed(async () => {
      await page.keyboard.press('ControlOrMeta+k');
      await page.getByRole('combobox').fill('contrato marco');
      await page
        .getByRole('option', { name: /Contrato marco/ })
        .first()
        .waitFor({ timeout: 10000 });
      await page.keyboard.press('Enter');
      await page.waitForURL(/\/knowledge\/documents\?doc=/, { timeout: 10000 });
      return {};
    });
    add(
      'Encontrar un documento conocido',
      '< 10 s',
      `${(r.ms / 1000).toFixed(1)} s · ⌘K + nombre + Enter`,
      r.ms < 10000,
    );
  } catch (e) {
    add(
      'Encontrar un documento conocido',
      '—',
      `error: ${String(e.message).split('\n')[0]}`,
      false,
    );
  }

  // 5 · Consultar una colaboración (1 clic desde su lista).
  try {
    await go('/projects');
    const link = page.getByRole('link', { name: 'Web y redes' }).first();
    await link.waitFor();
    await link.click();
    const ok = await page
      .waitForURL(/\/projects\/[0-9a-f-]{36}|rec=project(:|%3A)/i, { timeout: 10000 })
      .then(
        () => true,
        () => false,
      );
    const where = decodeURIComponent(new URL(page.url()).search).includes('rec=project:')
      ? 'su panel'
      : 'su ficha';
    add(
      'Consultar una colaboración',
      '1 clic desde su lista',
      ok ? `1 clic → ${where}` : `no se abrió (${page.url()})`,
      ok,
    );
  } catch (e) {
    add('Consultar una colaboración', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 6 · Definir una próxima acción (≤ 2 interacciones desde la ficha): «＋ Definir próxima acción» (1) deja el
  //     cursor en el campo; escribir y Enter (2) guarda.
  try {
    await go(`/projects/${process.env.P1}`);
    await page
      .getByRole('link', { name: /Definir próxima acción/ })
      .first()
      .click();
    await page.waitForSelector('[aria-modal="true"] [data-field="nextAction"]');
    await page.waitForTimeout(300);
    const focused = await page.evaluate(
      () => !!document.activeElement?.closest('[data-field="nextAction"]'),
    );
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().includes('/api/v1/projects/'),
      { timeout: 10000 },
    );
    await page.keyboard.type('Enviar la propuesta');
    await page.keyboard.press('Enter');
    const ok = await saved.then(
      (r) => r.ok(),
      () => false,
    );
    add(
      'Definir una próxima acción',
      '≤ 2 interacciones desde la ficha',
      `${focused ? 2 : 3} interacciones (enlace · escribir + Enter) · guardado: ${ok ? 'sí' : 'no'}`,
      focused && ok,
    );
  } catch (e) {
    add('Definir una próxima acción', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 7 · Identificar una integración con errores (< 5 s): la que falla es la primera tarjeta.
  try {
    const r = await timed(async () => {
      await go('/automation/integrations');
      await page.getByText('Notion').first().waitFor();
      const text = await page.locator('main').innerText();
      const pos = ['Notion', 'GitHub', 'Google Drive'].map((n) => text.indexOf(n));
      return { first: pos[0] >= 0 && pos.every((p) => p >= pos[0]) };
    });
    add(
      'Identificar una integración con errores',
      '< 5 s',
      `${(r.ms / 1000).toFixed(1)} s · la que falla sale la primera: ${r.first ? 'sí' : 'no'}`,
      r.ms < 5000 && r.first,
    );
  } catch (e) {
    add(
      'Identificar una integración con errores',
      '—',
      `error: ${String(e.message).split('\n')[0]}`,
      false,
    );
  }

  // 8 · Consultar facturas pendientes (≤ 2 clics): MariFer en el menú (1) y el enlace a las pendientes (2).
  try {
    await go('/');
    await page.locator(`${NAV} a[href="/marifer"]`).click();
    await page.waitForURL(/\/marifer/);
    await page.locator('main a[href="/marifer?tab=facturas&pending=1"]').first().click();
    const ok = await page.waitForURL(/tab=facturas&pending=1/, { timeout: 10000 }).then(
      () => true,
      () => false,
    );
    const listed =
      ok &&
      (await page
        .getByText('2026/01')
        .first()
        .isVisible()
        .catch(() => false));
    add(
      'Consultar facturas pendientes',
      '≤ 2 clics',
      `2 clics · la factura sin cobrar se ve: ${listed ? 'sí' : 'no'}`,
      ok && listed,
    );
  } catch (e) {
    add('Consultar facturas pendientes', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  // 9 · Distinguir sólo lectura y editable (inmediato): en el panel de un cliente de Twenty, el nombre lleva 🔒 y
  //     no se puede escribir; el estado, que es de CT, sí (las notas ya no son un campo: van en su bloque, 2026-12-30).
  try {
    await go(`/crm/clients?rec=client:${process.env.CLI}`);
    const name = page.locator('[aria-modal="true"] [data-field="name"]');
    await name.waitFor();
    // El bloqueo llega con la procedencia del registro, un instante después de pintarse el campo.
    await name.locator('input:disabled').waitFor({ timeout: 5000 }).catch(() => {});
    const lock = (await name.innerText()).includes('🔒');
    const nameDisabled = await name.locator('input').isDisabled();
    const notesEnabled = await page
      .locator('[aria-modal="true"] [data-field="status"] [role="switch"]')
      .isEnabled()
      .catch(() => false);
    const ok = lock && nameDisabled && notesEnabled;
    add(
      'Distinguir sólo lectura y editable',
      'Identificación inmediata',
      `al abrir: 🔒 y bloqueado en lo de Twenty (${lock && nameDisabled ? 'sí' : 'no'}), editable lo de CT (${notesEnabled ? 'sí' : 'no'})`,
      ok,
    );
  } catch (e) {
    add(
      'Distinguir sólo lectura y editable',
      '—',
      `error: ${String(e.message).split('\n')[0]}`,
      false,
    );
  }

  // 10 · Eliminación permanente (confirmación explícita en todos los casos): borrar una tarea desde la tabla abre
  //      un diálogo de alerta; cancelarlo no borra nada. Los demás borrados se repasan en el código (ver BUILD_LOG).
  try {
    await go('/tasks?view=nodate');
    const row = page.getByRole('row', { name: /Tarea para borrar/ });
    await row.waitFor();
    await row.getByRole('checkbox').check();
    await page
      .getByRole('button', { name: /^Borrar/ })
      .first()
      .click();
    const asked = await page
      .locator('[role="alertdialog"]')
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
    await page.keyboard.press('Escape');
    await page.reload({ waitUntil: 'domcontentloaded' });
    const still = await page
      .getByRole('row', { name: /Tarea para borrar/ })
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
    add(
      'Eliminación permanente',
      'Confirmación explícita en todos los casos',
      `diálogo de alerta: ${asked ? 'sí' : 'no'} · cancelar no borra: ${still ? 'sí' : 'no'}`,
      asked && still,
    );
  } catch (e) {
    add('Eliminación permanente', '—', `error: ${String(e.message).split('\n')[0]}`, false);
  }

  await ctx.close();
  return out;
}
