const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../score-submit-modal.js'), 'utf8');

async function scenario(kind) {
  const store = new Map();
  const attached = new Map();
  let calls = 0;

  function element(tag) {
    const selectors = new Map();
    return {
      tag, children: tag === 'dialog' ? [element('section')] : [], style: {}, events: {}, innerHTML: '', textContent: '',
      get firstElementChild() { return this.children[0]; },
      setAttribute() {}, showModal() {}, close() {},
      appendChild(child) { this.children.push(child); },
      remove() { attached.delete(this.id); },
      querySelector(selector) {
        if (!selectors.has(selector)) selectors.set(selector, element(selector));
        return selectors.get(selector);
      },
      addEventListener(type, listener) { this.events[type] = listener; },
      click() { this.events.click(); }
    };
  }

  const doc = {
    title: '人體消化大冒險', readyState: 'loading',
    head: element('head'),
    body: { appendChild(node) { attached.set(node.id, node); } },
    createElement: element,
    getElementById(id) { return attached.get(id); },
    addEventListener() {}
  };
  const context = vm.createContext({
    document: doc, URLSearchParams,
    location: { pathname: '/bio-digestive-game/', href: 'http://localhost/bio-digestive-game/', search: '' },
    window: { __DISABLE_BGS_AUTO_LOGIN__: true, bioTabletStorage: { id: 'digestive' }, addEventListener() {}, dispatchEvent() {} },
    localStorage: { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    sessionStorage: { getItem() {}, removeItem() {} },
    AbortController, CustomEvent: class {},
    setTimeout() {}, clearTimeout() {},
    fetch: async (_url, options) => {
      calls++;
      assert.equal(JSON.parse(options.body).score, 80);
      if (kind === 'offline') throw Error('offline');
      return {
        ok: kind !== 'http',
        async json() {
          if (kind === 'bad-json') throw Error('invalid JSON');
          return { status: kind === 'rejected' ? 'error' : 'success' };
        }
      };
    }
  });

  vm.runInContext(source, context);
  context.window.showScoreSubmitModal({
    class: '701', seat: '01', name: '陳小美', score: 80, submissionId: 'test'
  });
  const confirm = attached.get('identityConfirmModal');
  assert.ok(confirm);
  assert.equal(calls, 0);
  confirm.firstElementChild.children[1].click();
  await new Promise(setImmediate);
  assert.equal(calls, 1);

  const record = JSON.parse(store.get('bio_hall2_tablet_session_digestive')).result;
  assert.equal(record.synced, kind === 'ok');
  assert.equal(record.payload.name, '陳小美');
  assert.equal(record.payload.score, 80);
  const status = attached.get('resultModal').querySelector('#bgsStage1Box').innerHTML;
  assert.match(status, kind === 'ok' ? /已登錄試算表/ : /暫存於本機/);
  console.log('PASS submission', kind);
}

(async () => {
  for (const kind of ['ok', 'offline', 'http', 'bad-json', 'rejected']) await scenario(kind);
})();
