import { categories, cashCategories, cashReportRows, months, monthKey, sum, demo, cashPeriods, parseCsv, parseOfx, parseMoney, withoutAccount, reconciliationCandidates, reconcileStatement, undoReconciliation, categoryHistory, suggestCategory } from './finance.js?v=8'

const app = document.querySelector('#app')
const dialog = document.querySelector('#dialog')
const notice = document.querySelector('#notice')
const storageKey = 'maiam-financeiro-v1'
const workspace = document.querySelector('#workspace')
workspace.value = localStorage.getItem(storageKey + '-workspace') === 'local' ? 'local' : 'demo'
const activeStorageKey = () => workspace.value === 'demo' ? storageKey : storageKey + '-local'
let savedData = localStorage.getItem(activeStorageKey())
const data = JSON.parse(savedData || 'null') ||
  (workspace.value === 'demo' ? demo() : { accounts: [], rows: [] })
data.statement ??= []
workspace.addEventListener('change', () => {
  localStorage.setItem(storageKey + '-workspace', workspace.value)
  location.reload()
})
const routes = {
  geral: ['Visão geral', '⌂', 'Acompanhe os saldos e os lançamentos em aberto.'],
  movimentos: ['Movimentações', '⇄', 'Revise o histórico e organize receitas, despesas e transferências.'],
  contas: ['Contas bancárias', '▣', 'Acompanhe os saldos por conta financeira.'],
  fluxo: ['Fluxo de caixa', '▥', 'Acompanhe o previsto e o realizado por mês.'],
  dre: ['DRE gerencial', '▤', 'Acompanhe o resultado por mês de competência.']
}
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const numbers = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money = value => brl.format(value / 100)
const amount = value => value < 0 ? '(' + numbers.format(-value / 100) + ')' : numbers.format(value / 100)
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char])
const localDate = new Date()
const today = new Date(localDate - localDate.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
let year = workspace.value === 'demo' ? 2026 : new Date().getFullYear(), account = '', month = '5', showAv = false, status = '', page = 0
let noticeTimer
let movementView = 'statement', statementStatus = 'pending', statementQuery = '', statementMonth = ''
let movementQuery = ''
let editingEntry = ''
const plannerDrafts = new Map()
let chartObserver

function announce(message) {
  clearTimeout(noticeTimer)
  notice.textContent = message
  noticeTimer = setTimeout(() => { notice.textContent = '' }, 5000)
}

function save() {
  try {
    writeData(data)
    return true
  } catch (error) {
    announce('O navegador não conseguiu salvar. ' + error.message)
    return false
  }
}

function writeData(nextData) {
  const key = activeStorageKey()
  if (localStorage.getItem(key) !== savedData) {
    throw new Error('Os dados foram alterados em outra aba. Recarregue a página e tente novamente.')
  }
  const serialized = JSON.stringify(nextData)
  localStorage.setItem(key, serialized)
  savedData = serialized
}

const selectOptions = (options, selected) => options.map(([id, label]) =>
  '<option value="' + escape(id) + '"' + (String(id) === String(selected) ? ' selected' : '') + '>' + escape(label) + '</option>'
).join('')
const accountOptions = selected => selectOptions(data.accounts.map(item => [item.id, item.name]), selected)
const presetCategories = new Map(cashCategories.map(item => [item.id, item]))
const categoryList = () => [
  ...cashCategories.map(item => [item.id, item.name, item.title]),
  ...(data.customCategories || []).map(item => [item.id, item.name]),
  ...Object.entries(categories).map(([id, [name]]) => [id, name])
]
const categoryOptions = selected => selectOptions(categoryList().map(([id, name, title]) =>
  [id, title ? name + ' · ' + title : name]), selected)
const categoryGroup = id => presetCategories.get(id)?.group ||
  data.customCategories?.find(item => item.id === id)?.group || id
function categoryName(id) {
  const preset = presetCategories.get(id)
  if (preset) {
    return cashCategories.some(item => item.id !== id && item.name === preset.name)
      ? preset.name + ' · ' + preset.title : preset.name
  }
  return categories[id]?.[0] || data.customCategories?.find(item => item.id === id)?.name || categories.unknown[0]
}
const searchText = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim()
const label = (title, field) => '<label>' + title + field.replace(/^<(input|select)/, '<$1 aria-label="' + escape(title) + '"') + '</label>'
const button = (action, title, style = '') => '<button type="button" data-action="' + action + '" class="' + style + '">' + title + '</button>'
const card = (title, value) => '<div class="card"><span>' + title + '</span><strong>' + value + '</strong></div>'

function render() {
  editingEntry = ''
  chartObserver?.disconnect()
  const route = location.hash.slice(1)
  const active = Object.hasOwn(routes, route) ? route : 'fluxo'
  const [title, , description] = routes[active]
  document.querySelector('nav').innerHTML = Object.entries(routes).map(([id, item]) =>
    '<a href="#' + id + '"' + (id === active ? ' aria-current="page"' : '') + '><span aria-hidden="true">' + item[1] + '</span>' + item[0] + '</a>'
  ).join('')
  const accounts = data.accounts.filter(item => !account || item.id === account)
  const rows = data.rows.filter(item => !account || item.account === account)
  const availableYears = [...new Set([2026, year, ...[...data.rows, ...data.statement].flatMap(row =>
    [row.competence, row.expected, row.actual].filter(Boolean).map(date => +date.slice(0, 4)))])].sort((a,b) => b-a)
  const header = '<header><div><h1>' + title + '</h1><p>' + description + '</p></div><div class="actions">' +
    (active === 'contas' ? button('reset-data', 'Resetar dados', 'danger') + button('account', '+ Nova conta', 'primary') :
      button('import', '↑ Importar extrato') + button('new', '+ Novo lançamento', 'primary')) + '</div></header>'
  const filter = '<div class="filters">' + label('Ano', '<select id="year">' +
    selectOptions(availableYears.map(n => [n,n]), year) + '</select>') +
    label('Conta financeira', '<select id="account"><option value="">Todas as contas</option>' + accountOptions(account) + '</select>') +
    (active === 'fluxo' || active === 'geral' ? label('Mês do resumo', '<select id="month">' + selectOptions(months.map((name,i) => [i,name]), month) + '</select>') : '') +
    (active === 'movimentos' && movementView === 'rows' ? label('Buscar lançamentos', '<input id="movement-search" type="search" value="' + escape(movementQuery) + '" placeholder="Descrição ou categoria">') +
      label('Situação', '<select id="status">' + selectOptions([
      ['', 'Todas'], ['paid', 'Quitados'], ['pending', 'Em aberto'], ['unknown', 'A classificar']
    ], status) + '</select>') + (data.accounts.length > 1 ? button('transfer', 'Transferir entre contas') : '') : '') +
    (active === 'movimentos' && movementView === 'statement' ?
      label('Mês', '<select id="statement-month">' + selectOptions([['','Todos os meses'], ...months.map((name,i) => [String(i+1).padStart(2,'0'),name])],statementMonth) + '</select>') +
      label('Situação', '<select id="statement-status">' + selectOptions([['pending','Pendentes'],['linked','Conciliados'],['archived','Arquivados']],statementStatus) + '</select>') +
      label('Buscar no extrato', '<input type="search" id="statement-query" value="' + escape(statementQuery) + '" placeholder="Histórico, referência ou valor">') : '') +
    (active === 'dre' ? label('Análise vertical', '<select id="av">' + selectOptions([['no','Ocultar'],['yes','Exibir AV']], showAv ? 'yes' : 'no') + '</select>') : '') +
    '</div>'
  if (active === 'contas') {
    app.innerHTML = header + '<div class="filters"></div><div class="account-list">' + data.accounts.map(item => {
      const balance = (item.since <= today ? item.opening : 0) + sum(data.rows, row =>
        row.account === item.id && row.actual && row.actual >= item.since && row.actual <= today)
      const id = escape(item.id)
      return '<article class="card"><span>' + escape(item.name) + '</span><strong>' + money(balance) +
        '</strong><p>Saldo inicial de ' + money(item.opening) + ' em ' + formatDate(item.since) + '</p>' +
        '<div class="actions account-actions"><button data-action="view-account" data-id="' + id +
        '">Ver movimentações</button<button class="subtle" data-action="edit-account" data-id="' + id +
        '">Editar saldo inicial</button><button class="danger" data-action="delete-account" data-id="' + id +
        '">Excluir conta</button></div></article>'
    }).join('') + (data.accounts.length ? '' : '<p>Cadastre uma conta ou importe um CSV para começar.</p>') + '</div>'
    return
  }

  if (active === 'dre') {
    app.innerHTML = header + filter + dreTable(rows)
    return
  }
  if (active === 'movimentos') {
    const tabs = '<nav class="movement-tabs" aria-label="Visões de movimentações">' +
      [['statement','Conciliação'],['rows','Todos os lançamentos']].map(([id,title]) =>
        '<button type="button" data-action="movement-view" data-id="' + id + '" aria-pressed="' + (movementView === id) + '">' + title + '</button>').join('') + '</nav>'
    app.innerHTML = header + tabs + filter + '<div id="movement-results">' +
      (movementView === 'statement' ? reconciliationList() : movementTable(rows)) + '</div>'
    return
  }

  const planned = cashPeriods(accounts, rows, year, 'expected')
  const realized = cashPeriods(accounts, rows, year, 'actual')
  const current = realized[+month]
  app.innerHTML = header + filter + '<section class="cards" aria-label="Resumo do mês">' +
    card('Saldo no fim do mês', money(current.balance)) + card('Recebimentos no mês', money(current.income)) +
    card('Pagamentos no mês', money(-current.payment)) + '</section>' +
    '<section class="panel"><div class="panel-heading"><h2>Evolução do saldo</h2><div class="legend"><span>Previsto</span><span>Realizado</span></div></div>' +
    '<canvas id="chart" role="img" aria-label="Evolução mensal do saldo previsto e realizado. Os valores estão na tabela de fluxo mensal."></canvas></section>' +
    (active === 'fluxo' ? cashTable(planned, realized) :
      '<section class="cards">' + card('Lançamentos em aberto', rows.filter(row => !row.actual).length) +
      card('A classificar', rows.filter(row => row.category === 'unknown' && !row.transfer).length) + '</section>' + cashTable(planned, realized))
  drawChart(planned, realized)
  chartObserver = new ResizeObserver(() => drawChart(planned, realized))
  chartObserver.observe(document.querySelector('#chart'))
}

function report(title, mainColumns, subColumns, rows, summary) {
  const groups = mainColumns.map(name => '<th colspan="' + subColumns.length + '" scope="colgroup">' + name + '</th>').join('')
  const subhead = mainColumns.flatMap(() => subColumns.map(name => '<th scope="col">' + name + '</th>')).join('')
  return '<section class="panel table-panel"><h2>' + title + '</h2>' +
    (summary || '') + '<div class="scroll" tabindex="0" aria-label="' + title + '"><table class="report"><thead><tr><th rowspan="2" scope="col">Categoria</th>' +
    groups + '</tr><tr>' + subhead + '</tr></thead><tbody>' + rows.map(row =>
      '<tr class="' + (row.style || '') + '"><th scope="row" style="font-weight:inherit">' + row.name + '</th>' +
      row.values.map(value => '<td>' + value + '</td>').join('') + '</tr>'
    ).join('') + '</tbody></table></div></section>'
}

function cashTable(planned, realized) {
  const rows = cashReportRows(planned, realized, new Map(categoryList())).map(row => ({
    ...row, name: escape(row.name), values: row.values.map(value => value === null ? '' : amount(value))
  }))
  return report('Fluxo mensal', [...months.map(name => name + ' ' + year), 'Total'], ['Previsto','Realizado'], rows)
}

function dreTable(rows) {
  const yearRows = rows.filter(row => !row.transfer && row.competence?.startsWith(String(year)))
    .map(row => ({ ...row, category: categoryGroup(row.category) }))
  const periods = months.map((_, index) => yearRows.filter(row => row.competence.startsWith(monthKey(year, index))))
  periods.push(yearRows)
  const definition = [
    ['Receita bruta de vendas',['sales'],'group'],
    ['Deduções da receita bruta',['taxes'],'child'],
    ['Receita líquida de vendas',['sales','taxes'],'total'],
    ['Custos operacionais',['costs'],'child'],
    ['Lucro bruto',['sales','taxes','costs'],'total'],
    ['Despesas operacionais',['expenses'],'child'],
    ['Resultado operacional',['sales','taxes','costs','expenses'],'total'],
    ['Receitas e despesas financeiras',['financial'],'child'],
    ['Outras receitas e despesas não operacionais',['other'],'child'],
    ['Resultado líquido',['sales','taxes','costs','expenses','financial','other'],'total'],
    ['Investimentos e empréstimos',['investments'],'child'],
    ['Resultado final',Object.keys(categories).filter(key => key !== 'unknown'),'total'],
    ['A classificar',['unknown'],'']
  ]
  const values = definition.map(([name, keys, style]) => ({
    name, style,
    values: periods.flatMap(period => {
      const total = sum(period, row => keys.includes(row.category))
      const gross = sum(period, row => row.category === 'sales')
      return showAv ? [amount(total), gross ? (total / gross).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 }) : 'n.a.'] : [amount(total)]
    })
  }))
  return report('Resultado por competência', [...months.map(name => name + ' ' + year), 'Total'], showAv ? ['Valor','AV'] : ['Valor'], values)
}

function reconciliationList() {
  const query = statementQuery.trim().toLocaleLowerCase('pt-BR')
  const visible = data.statement.filter(entry =>
    (!account || entry.account === account) && entry.actual.startsWith(year + '-') &&
    (!statementMonth || entry.actual.slice(5, 7) === statementMonth) &&
    (statementStatus === 'linked' ? entry.rowId : statementStatus === 'archived' ? entry.archived : !entry.archived && !entry.rowId) &&
    (!query || [entry.description, entry.memo, entry.reference, money(entry.amount)].some(value =>
      value?.toLocaleLowerCase('pt-BR').includes(query))))
    .sort((a, b) => b.actual.localeCompare(a.actual))
  const pageSize = 20
  const last = Math.max(0, Math.ceil(visible.length / pageSize) - 1)
  page = Math.min(page, last)
  const pastCategories = statementStatus === 'pending' ? categoryHistory(data) : new Map()
  const pairs = visible.slice(page * pageSize, (page + 1) * pageSize).map((entry, index) => {
    const id = escape(entry.id)
    const bankName = data.accounts.find(bank => bank.id === entry.account)?.name
    const row = entry.rowId ? data.rows.find(item => item.id === entry.rowId) : suggestedMovement(entry)
    const formId = 'planner-' + index
    const state = entry.rowId ? '<span class="pill">Conciliado</span>' : entry.archived ? '<span class="pill">Arquivado</span>' :
      row ? '<span>Sugestão de vínculo</span><button type="submit" form="' + formId +
        '" class="primary" value="reconcile">Conciliar</button>' : ''
    const statementActions = entry.rowId ?
      '<button class="danger" data-action="undo-reconciliation" data-id="' + id + '">Excluir conciliação</button>' :
      entry.archived ?
      '<button class="subtle" data-action="restore-statement" data-id="' + id + '">Restaurar</button>' :
      '<button class="subtle" data-action="archive-statement" data-id="' + id + '">Arquivar</button>'
    const history = (entry.memo ? '<span>' + escape(entry.memo) + '</span>' : '') +
      (entry.reference ? '<span>Referência ' + escape(entry.reference) + '</span>' : '')
    const left = reconciliationCard('Extrato bancário', entry, entry.actual, bankName, statementActions, history)
    const right = plannerCard(entry, row, formId, pastCategories)
    return '<section class="reconciliation-pair">' + left + '<div class="reconciliation-action">' + state + '</div>' + right + '</section>'
  }).join('')
  return (pairs || '<p class="panel">Nenhum item de extrato para os filtros selecionados.</p>') +
    (last ? '<div class="pagination">' + (page ? button('previous','Anterior','subtle') : '') +
      '<span>Página ' + (page + 1) + ' de ' + (last + 1) + '</span>' +
      (page < last ? button('next','Próxima','subtle') : '') + '</div>' : '')
}

function reconciliationCard(title, row, date, detail, actions, history = '') {
  const sign = row.amount < 0 ? 'negative' : 'positive'
  return '<article class="panel reconciliation-card"><h2>' + title + '</h2>' +
    '<div class="reconciliation-meta"><time datetime="' + escape(date) + '">' + formatDate(date) +
    '</time><strong class="' + sign + '">' + money(row.amount) + '</strong></div>' +
    '<div class="reconciliation-description"><strong>' + escape(row.description) + '</strong>' +
    history + '<span>' + escape(detail) + '</span></div>' +
    (actions ? '<footer class="actions">' + actions + '</footer>' : '') + '</article>'
}

function categoryButton(id, name, selected, title) {
  return '<button type="button" data-action="select-category" data-id="' + escape(id) +
    '" aria-pressed="' + (id === selected) + '">' + escape(name) +
    (title ? '<small>' + escape(title) + '</small>' : '') + '</button>'
}

function categoryPicker(selected, hint) {
  const options = categoryList().map(([id, name, title]) => categoryButton(id, name, selected, title)).join('')
  return '<div class="category-picker"><span>Categoria</span>' +
    '<input type="hidden" name="category" value="' + escape(selected) + '">' +
    '<details><summary>' + escape(categoryName(selected)) + '</summary>' +
    '<div class="category-menu"><input type="search" aria-label="Buscar categoria" placeholder="Buscar categoria">' +
    '<div class="category-options">' + options + '</div>' +
    '<p hidden>Nenhuma categoria encontrada</p>' + button('add-category', '+ Nova categoria') +
    '</div></details>' + hint + '</div>'
}

function selectCategory(picker, id) {
  const field = picker.querySelector('[name="category"]')
  field.value = id
  field.dispatchEvent(new Event('change', { bubbles: true }))
  picker.querySelector('summary').textContent = categoryName(id)
  picker.querySelector('.category-hint')?.remove()
  picker.querySelectorAll('[data-action="select-category"]').forEach(option => {
    option.setAttribute('aria-pressed', String(option.dataset.id === id))
  })
  const search = picker.querySelector('[type="search"]')
  search.value = ''
  search.dispatchEvent(new Event('input', { bubbles: true }))
  picker.querySelector('details').open = false
  picker.querySelector('summary').focus()
}

function addCategoryForm(picker) {
  const query = picker.querySelector('[type="search"]').value.trim()
  const groups = Object.entries(categories).filter(([id]) => id !== 'unknown').map(([id, [name]]) => [id, name])
  const fields = label('Nome da categoria', '<input name="name" required maxlength="80" value="' + escape(query) + '">') +
    label('Grupo na DRE', '<select name="group" required><option value="">Selecione o grupo</option>' +
      selectOptions(groups, '') + '</select>')
  openForm('Nova categoria', fields, 'Adicionar categoria', form => {
    const name = form.get('name').trim()
    if (!name) throw new Error('Informe o nome da categoria.')
    if (categoryList().some(([, existing]) => searchText(existing) === searchText(name))) {
      throw new Error('Já existe uma categoria com esse nome.')
    }
    const group = form.get('group')
    if (!groups.some(([id]) => id === group)) throw new Error('Selecione um grupo na DRE.')
    const category = { id: crypto.randomUUID(), name, group }
    const nextData = { ...data, customCategories: [...(data.customCategories || []), category] }
    writeData(nextData)
    data.customCategories = nextData.customCategories
    dialog.close()
    app.querySelectorAll('.category-options').forEach(list => {
      list.insertAdjacentHTML('beforeend', categoryButton(category.id, name))
    })
    selectCategory(picker, category.id)
    announce('Categoria adicionada.')
  })
}

function categoryHint({ matches, selected }) {
  if (!matches.length) return ''
  if (selected) {
    return '<p class="category-hint">Sugerida com base em ' + matches[0].count + ' conciliações anteriores</p>'
  }
  const options = matches.slice(0, 3).map(({ category, count }) =>
    '<button type="button" class="subtle" data-action="select-category" data-id="' + escape(category) +
    '">' + escape(categoryName(category)) + ' (' + count + ')</button>').join('')
  return '<div class="category-hint"><span>Usadas em extratos semelhantes</span>' + options + '</div>'
}

function plannerCard(entry, row, formId, history) {
  const id = escape(entry.id)
  const editing = editingEntry === entry.id
  const draft = plannerDrafts.get(entry.id)
  const current = draft?.category || row?.category || 'unknown'
  const suggestion = current === 'unknown' && !draft?.category ? suggestCategory(entry, history) : { matches: [] }
  const category = suggestion.selected || current
  const description = draft?.description ?? row?.description ?? entry.description
  const classification = categoryPicker(category, categoryHint(suggestion))
  const title = '<article class="panel reconciliation-card"><h2>Lançamento do planejador</h2>'
  if (!row && entry.archived) {
    return title + '<div class="reconciliation-empty"><strong>Nenhum lançamento correspondente</strong></div></article>'
  }
  let fields
  let actions
  if (!row) {
    fields = '<strong>Nenhum lançamento correspondente</strong>' +
      movementFields({ category, description, competence: draft?.competence || entry.actual }, true, classification)
    actions = '<button type="button" data-action="link-statement" data-id="' + id + '">Vincular lançamento</button>' +
      '<button type="submit" class="primary">Criar e conciliar</button>'
  } else if (editing) {
    const summary = row.statementId ? '<div class="reconciliation-meta"><span>' + formatDate(entry.actual) +
      '</span><strong class="' + (entry.amount < 0 ? 'negative' : 'positive') + '">' + money(entry.amount) + '</strong></div>' : ''
    fields = summary + movementFields({ ...row, ...draft, category, description }, false, classification)
    actions = button('cancel-planner', 'Cancelar', 'subtle') + '<button class="primary" type="submit">Salvar</button>'
  } else {
    const date = row.actual || row.expected
    fields = '<div class="reconciliation-meta"><time datetime="' + escape(date) + '">' + formatDate(date) +
      '</time><strong class="' + (row.amount < 0 ? 'negative' : 'positive') + '">' + money(row.amount) + '</strong></div>' +
      descriptionField(description) + classification
    actions = '<button type="button" data-action="edit-planner" data-id="' + id + '">Editar</button>' +
      (entry.rowId ? '<button type="submit" class="primary">Salvar</button>' :
        '<button type="button" class="subtle" data-action="link-statement" data-id="' + id + '">Escolher outro</button>')
  }
  return title + '<form class="planner-editor" id="' + formId + '" data-entry="' + id + '">' + fields +
    '<p class="error" role="alert"></p><footer class="actions">' + actions + '</footer></form></article>'
}

function suggestedMovement(entry) {
  if (entry.archived || entry.rowId) return
  const exact = reconciliationCandidates(data.rows, entry).filter(row => (row.actual || row.expected) === entry.actual)
  if (exact.length === 1) return exact[0]
}

function statementForm(id) {
  const entry = data.statement.find(item => item.id === id && !item.rowId && !item.archived)
  if (!entry) return
  const context = '<p><strong>' + escape(entry.description) + '</strong> · ' + money(entry.amount) + ' · ' +
    formatDate(entry.actual) + '</p>'
  const complete = rowId => {
    const row = data.rows.find(item => item.id === rowId)
    const suggestion = row?.category === 'unknown' ? suggestCategory(entry, categoryHistory(data)) : {}
    const category = plannerDrafts.get(id)?.category || suggestion.selected
    const rows = category ? data.rows.map(row => row.id === rowId ? { ...row, category } : row) : data.rows
    replaceData(reconcileStatement({ ...data, rows }, id, rowId), 'Lançamento conciliado.', false)
    plannerDrafts.delete(id)
  }
  const choices = reconciliationCandidates(data.rows,entry).map(row =>
    [row.id, row.description + ' · ' + formatDate(row.actual || row.expected)])
  if (!choices.length) {
    openForm('Vincular lançamento', context + '<p>Nenhum lançamento disponível com a mesma conta e valor.</p>',
      'Voltar', () => dialog.close())
    return
  }
  openForm('Vincular lançamento', context + label('Lançamento', '<select name="row" required><option value="">Selecione</option>' +
    selectOptions(choices,'') + '</select>'), 'Vincular e conciliar', form => complete(form.get('row')))
}

function undoReconciliationForm(id) {
  const entry = data.statement.find(item => item.id === id && item.rowId)
  if (!entry) return
  const effect = entry.reconciliation?.createdFromStatement
    ? 'O lançamento criado a partir deste extrato será excluído do planejador.'
    : entry.reconciliation?.previousActual === ''
      ? 'O lançamento será mantido e voltará a ficar em aberto.'
      : 'O lançamento e sua data de quitação serão mantidos.'
  const details = '<p><strong>' + escape(entry.description) + '</strong> · ' + money(entry.amount) +
    ' · ' + formatDate(entry.actual) + '</p><p>O item do extrato voltará para Pendentes. ' + effect + '</p>'
  openForm('Excluir conciliação?', details, 'Excluir conciliação', () => {
    const nextData = undoReconciliation(data, id)
    replaceData(nextData, 'Conciliação excluída. Item devolvido a Pendentes.', false)
    plannerDrafts.delete(id)
    statementStatus = 'pending'
    page = 0
    render()
  }, true)
}

function archiveStatement(id, archived) {
  const entry = data.statement.find(item => item.id === id && !item.rowId)
  if (!entry) return
  const nextData = { ...data, statement: data.statement.map(item => item.id === id ? { ...item, archived } : item) }
  try {
    replaceData(nextData, archived ? 'Item arquivado.' : 'Item restaurado na fila de conciliação.',false)
  } catch (error) {
    announce(error.message)
  }
}

function movementCategory(row) {
  if (row.transfer) return 'Transferência'
  const name = categoryName(row.category)
  return row.originalCategory && row.category === 'unknown' ? name + ' · ' + row.originalCategory : name
}

function movementTable(rows) {
  const query = movementQuery.trim().toLocaleLowerCase('pt-BR')
  const visible = rows.filter(row =>
    (!query || [row.description, movementCategory(row)].some(value =>
      value?.toLocaleLowerCase('pt-BR').includes(query))) && [row.competence,row.actual,row.expected].some(date => date?.startsWith(String(year))) &&
    (!status || (status === 'unknown' ? row.category === 'unknown' && !row.transfer : status === 'paid' ? row.actual : !row.actual)))
    .sort((a,b) => (b.actual || b.expected).localeCompare(a.actual || a.expected))
  const pageSize = 40
  const last = Math.max(0, Math.ceil(visible.length / pageSize) - 1)
  page = Math.min(page, last)
  const body = visible.slice(page * pageSize, (page + 1) * pageSize).map(row => {
    const name = data.accounts.find(item => item.id === row.account)?.name
    return '<tr><td>' + escape(row.description) + '</td><td>' + escape(name) + '</td><td>' + escape(movementCategory(row)) + '</td><td>' +
      formatDate(row.competence) + '</td><td>' + formatDate(row.actual || row.expected) + '</td><td>' + money(row.amount) +
      '</td><td><span class="pill ' + (row.actual ? '' : 'pending') + '">' + (row.actual ? 'Quitado' : 'Em aberto') + '</span></td><td>' +
      (row.transfer ? '—' : '<button class="subtle" data-action="edit" data-id="' + escape(row.id) + '">Editar</button>') + '</td></tr>'
  }).join('')
  return '<section class="panel table-panel"><h2>Lançamentos</h2><div class="scroll"><table><thead><tr>' +
    ['Descrição','Conta','Categoria','Competência','Data de caixa','Valor','Situação','Ação'].map(name => '<th scope="col">' + name + '</th>').join('') +
    '</tr></thead><tbody>' + (body || '<tr><td class="empty" colspan="8">Nenhum lançamento para os filtros selecionados.</td></tr>') +
    '</tbody></table></div><div class="pagination">' + button('previous','Anterior','subtle') +
    '<span>' + visible.length + ' lançamentos · Página ' + (page + 1) + ' de ' + (last + 1) + '</span>' +
    (page < last ? button('next','Próxima','subtle') : '') + '</div></section>'
}

function formatDate(date) {
  return date ? date.split('-').reverse().join('/') : '—'
}

function drawChart(planned, realized) {
  const canvas = document.querySelector('#chart')
  if (!canvas) return
  const width = canvas.clientWidth, height = canvas.clientHeight
  const ratio = window.devicePixelRatio || 1
  canvas.width = width * ratio
  canvas.height = height * ratio
  const ctx = canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  const last = realized.findLastIndex(item => item.rows.length || item.opening)
  const actual = realized.slice(0, last + 1)
  const source = [...planned, ...actual].map(item => item.balance)
  const min = Math.min(0, ...source), max = Math.max(100, ...source)
  const left = 69, right = width - 14, top = 9, bottom = height - 26
  const y = value => bottom - (value - min) / (max - min) * (bottom - top)
  const x = index => left + (right - left) * index / 11
  ctx.font = '11px system-ui'
  ctx.textAlign = 'right'
  for (let i = 0; i <= 4; i++) {
    const value = min + (max - min) * i / 4
    const line = y(value)
    ctx.beginPath(); ctx.moveTo(left,line); ctx.lineTo(right,line)
    ctx.strokeStyle = '#dce1e5'; ctx.stroke()
    ctx.fillStyle = '#516071'
    ctx.fillText(Math.round(value / 100).toLocaleString('pt-BR'), left - 6, line + 4)
  }
  ctx.textAlign = 'center'
  months.forEach((name,index) => {
    if (width > 530 || index % 2 === 0) ctx.fillText(name,x(index),height - 5)
  })
  if (actual.length) {
    ctx.beginPath()
    ctx.moveTo(x(0), y(0))
    actual.forEach((item,index) => ctx.lineTo(x(index),y(item.balance)))
    ctx.lineTo(x(actual.length - 1),y(0))
    ctx.closePath()
    ctx.fillStyle = '#def3ec'
    ctx.fill()
  }
  for (const [series,color,dash] of [[planned,'#788496',[6,5]],[actual,'#13846a',[]]]) {
    ctx.beginPath()
    series.forEach((item,index) => index ? ctx.lineTo(x(index),y(item.balance)) : ctx.moveTo(x(index),y(item.balance)))
    ctx.strokeStyle = color
    ctx.lineWidth = 2.5
    ctx.setLineDash(dash)
    ctx.stroke()
  }
  ctx.setLineDash([])
  for (const [index,item] of actual.entries()) {
    ctx.beginPath(); ctx.arc(x(index),y(item.balance),3,0,Math.PI * 2)
    ctx.fillStyle = 'white'; ctx.fill(); ctx.strokeStyle = '#13846a'; ctx.stroke()
  }
}

function openForm(title, fields, submit, onSubmit, destructive = false) {
  dialog.innerHTML = '<form><h2 id="dialog-title">' + title + '</h2>' + fields +
    '<p class="error" role="alert"></p><footer>' + button('close','Cancelar','subtle') +
    '<button class="' + (destructive ? 'danger-primary' : 'primary') + '" type="submit">' + submit + '</button></footer></form>'
  dialog.setAttribute('aria-labelledby', 'dialog-title')
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault()
    const form = event.currentTarget
    const submitButton = form.querySelector('[type="submit"]')
    submitButton.disabled = true
    try {
      await onSubmit(new FormData(form))
    } catch (error) {
      form.querySelector('.error').textContent = error.message
    } finally {
      submitButton.disabled = false
    }
  })
}

function dateField(title, name, value, required = false) {
  return label(title, '<input type="date" name="' + name + '" value="' + escape(value) + '"' + (required ? ' required' : '') + '>')
}

function finish(message) {
  const saved = save()
  dialog.close()
  render()
  if (saved && message) announce(message)
}

function replaceData(nextData, message, resetFilters = true) {
  writeData(nextData)
  Object.assign(data, nextData)
  if (resetFilters) {
    plannerDrafts.clear()
    account = ''
    status = ''
    movementQuery = ''
    statementMonth = ''
    statementQuery = ''
    statementStatus = 'pending'
    page = 0
  }
  dialog.close()
  render()
  announce(message)
}

function deleteAccountForm(id) {
  const bank = data.accounts.find(item => item.id === id)
  if (!bank) return
  const nextData = withoutAccount(data, id)
  const direct = data.rows.filter(row => row.account === id).length
  const linked = data.rows.length - nextData.rows.length - direct
  const details = '<p>A conta <strong>' + escape(bank.name) + '</strong>, seu saldo inicial e seus ' + direct +
    ' lançamentos serão excluídos deste ambiente.</p>' +
    (linked ? '<p>Também serão excluídas ' + linked + ' contrapartidas de transferências vinculadas em outras contas.</p>' : '') +
    '<p>Esta ação é permanente.</p>'
  openForm('Excluir conta bancária?', details, 'Excluir conta', () => replaceData(nextData, 'Conta excluída.'), true)
}

function resetDataForm() {
  const isDemo = workspace.value === 'demo'
  const details = '<p>Esta ação apaga as alterações em <strong>' +
    (isDemo ? 'Demonstração' : 'Meus dados locais') + '</strong>, incluindo todas as contas, lançamentos e importações.</p>' +
    '<p>' + (isDemo ? 'Os dados fictícios originais serão restaurados.' : 'O ambiente ficará vazio.') +
    ' O outro ambiente será preservado.</p>' +
    label('Digite RESETAR para confirmar', '<input name="confirmation" autocomplete="off" required>')
  openForm('Resetar dados?', details, 'Resetar dados', form => {
    if (form.get('confirmation').trim() !== 'RESETAR') throw new Error('Digite RESETAR para confirmar.')
    const nextData = isDemo ? demo() : { accounts: [], rows: [], statement: [] }
    replaceData(nextData, 'Dados resetados.')
  }, true)
}

function checkOpening(accountId, ...dates) {
  const bank = data.accounts.find(item => item.id === accountId)
  if (dates.some(date => date && date < bank.since)) {
    throw new Error('A data de caixa deve ser igual ou posterior à abertura de ' + bank.name + ' (' + formatDate(bank.since) + ').')
  }
}

function descriptionField(value) {
  return label('Descrição', '<input name="description" required maxlength="180" value="' + escape(value) + '">')
}

function movementFields(row, creatingFromStatement = false, classification) {
  const description = descriptionField(row?.description)
  classification ??= label('Categoria', '<select name="category">' + categoryOptions(row?.category || 'unknown') + '</select>')
  const competence = dateField('Competência', 'competence', row?.competence || today, true)
  if (creatingFromStatement) return description + '<div class="fields">' + classification + competence + '</div>'

  const expected = dateField('Pagamento esperado', 'expected', row?.expected || today, true)
  if (row?.statementId) {
    return description + classification + '<div class="fields">' + competence + expected + '</div>'
  }
  const type = label('Tipo', '<select name="type">' + selectOptions([['in','Receita'],['out','Despesa']], row?.amount < 0 ? 'out' : 'in') + '</select>')
  const value = label('Valor (R$)', '<input name="value" inputmode="decimal" required placeholder="0,00" value="' +
    (row ? (Math.abs(row.amount) / 100).toFixed(2).replace('.', ',') : '') + '">')
  const bank = label('Conta financeira', '<select name="account">' + accountOptions(row?.account || account) + '</select>')
  return description + '<div class="fields">' + type + value + classification + bank +
    competence + expected + dateField('Quitação (opcional)', 'actual', row?.actual) + '</div>'
}

function updatedMovement(form, row, entry) {
  const item = Object.fromEntries(form)
  const description = item.description.trim()
  if (!description) throw new Error('Informe a descrição do lançamento.')
  if (row && !form.has('competence')) return { ...row, description, category: item.category }
  const updated = {
    ...row, id: row?.id || crypto.randomUUID(), description, category: item.category,
    competence: item.competence, expected: item.expected || entry?.actual
  }
  if (entry && !row) return updated
  if (row?.statementId) {
    checkOpening(row.account, row.actual, updated.expected)
    return updated
  }
  const cents = parseMoney(item.value)
  if (!(cents > 0) && !(cents === 0 && row?.amount === 0)) {
    throw new Error('Informe um valor positivo em reais, com até duas casas decimais.')
  }
  checkOpening(item.account, item.actual, item.expected)
  return { ...updated, account: item.account, actual: item.actual, amount: item.type === 'out' ? -cents : cents }
}

function saveMovement(form, row, entry, reconcile = false) {
  const updated = updatedMovement(form, row, entry)
  if (entry && !row) {
    replaceData(reconcileStatement(data, entry.id, null, updated), 'Lançamento conciliado.', false)
    return
  }
  const rows = row ? data.rows.map(item => item.id === row.id ? updated : item) : [...data.rows, updated]
  const nextData = { ...data, rows }
  if (reconcile) {
    if (updated.account !== entry.account || updated.amount !== entry.amount ||
        (updated.actual && updated.actual !== entry.actual)) {
      throw new Error('Para conciliar, a conta e o valor devem coincidir com o extrato. A quitação deve estar vazia ou ter a data do extrato.')
    }
    replaceData(reconcileStatement(nextData, entry.id, row.id), 'Lançamento conciliado.', false)
    return
  }
  replaceData(nextData, 'Lançamento salvo.', false)
}

function movementForm(row) {
  if (!data.accounts.length) {
    accountForm()
    return
  }
  openForm(row ? 'Editar lançamento' : 'Novo lançamento', movementFields(row), 'Salvar lançamento',
    form => saveMovement(form, row))
}

function accountForm(bank) {
  const nameField = bank ? '<p>' + escape(bank.name) + '</p>' :
    label('Nome da conta', '<input name="name" required maxlength="100">')
  const initial = ((bank?.opening ?? 0) / 100).toFixed(2).replace('.', ',')
  openForm(bank ? 'Editar saldo inicial' : 'Nova conta bancária', nameField +
    '<div class="fields">' + label('Saldo inicial (R$)', '<input name="opening" inputmode="decimal" value="' + initial + '" required>') +
    dateField('Data de abertura no sistema', 'since', bank?.since || today, true) + '</div>',
    bank ? 'Salvar saldo inicial' : 'Criar conta', form => {
      const name = bank?.name ?? form.get('name').trim()
      const opening = parseMoney(form.get('opening'))
      const since = form.get('since')
      if (!name || !Number.isFinite(opening)) throw new Error('Informe o nome e um saldo inicial válido.')
      if (!bank && data.accounts.some(item => item.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('Já existe uma conta com esse nome.')
      }
      if (bank && [...data.rows, ...data.statement].some(row => row.account === bank.id &&
        [row.actual, row.expected].some(date => date && date < since))) {
        throw new Error('A abertura precisa ser igual ou anterior à primeira movimentação de caixa da conta.')
      }
      const accounts = bank
        ? data.accounts.map(item => item.id === bank.id ? { ...item, opening, since } : item)
        : [...data.accounts, { id: crypto.randomUUID(), name, opening, since }]
      replaceData({ ...data, accounts }, bank ? 'Saldo inicial atualizado.' : 'Conta criada.', false)
    })
}

function transferForm() {
  openForm('Transferir entre contas', '<div class="fields">' +
    label('Conta de origem','<select name="from">' + accountOptions(account) + '</select>') +
    label('Conta de destino','<select name="to">' + accountOptions(data.accounts.find(item => item.id !== (account || data.accounts[0].id))?.id) + '</select>') +
    label('Valor (R$)','<input name="amount" inputmode="decimal" required>') +
    dateField('Data da transferência','date',today,true) + '</div>', 'Salvar transferência', form => {
    const from = form.get('from'), to = form.get('to'), date = form.get('date'), cents = parseMoney(form.get('amount'))
    if (from === to) throw new Error('Selecione duas contas diferentes.')
    if (!(cents > 0)) throw new Error('Informe um valor positivo para a transferência.')
    checkOpening(from,date)
    checkOpening(to,date)
    const transfer = crypto.randomUUID()
    const details = { transfer, description: 'Transferência entre contas', category: 'unknown', competence: date, actual: date, expected: date }
    data.rows.push(
      { ...details, id: crypto.randomUUID(), account: from, amount: -cents },
      { ...details, id: crypto.randomUUID(), account: to, amount: cents }
    )
    finish('Transferência salva.')
  })
}

function importForm() {
  openForm('Importar extrato', '<p>Use o CSV do Conta Azul ou um extrato OFX. O OFX entra na fila de conciliação. O CSV importa os lançamentos para classificação.</p>' +
    label('Arquivo', '<input type="file" name="file" accept=".csv,.ofx" required>') +
    label('Conta de destino do OFX', '<select name="account">' + accountOptions(account) + '</select>'),
    'Conferir arquivo', async form => {
      const file = form.get('file')
      if (file.size > 10 * 1024 * 1024) throw new Error('O arquivo deve ter até 10 MB.')
      const bytes = await file.arrayBuffer()
      let text = new TextDecoder().decode(bytes)
      if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(bytes)
      const isOfx = /\.ofx$/i.test(file.name)
      const destination = data.accounts.find(item => item.id === form.get('account'))
      if (isOfx && !destination) throw new Error('Cadastre uma conta bancária antes de importar o OFX.')
      if (!isOfx && !/\.csv$/i.test(file.name)) throw new Error('Selecione um arquivo CSV ou OFX.')
      const input = isOfx ? parseOfx(text,destination.name) : parseCsv(text)
      const known = new Set([...data.rows, ...data.statement].map(row => row.source).filter(Boolean))
      const banks = new Map(data.accounts.map(item => [item.name.toLowerCase(), { ...item }]))
      const imported = []
      let invalid = 0, duplicate = 0, beforeOpening = 0
      for (const row of input) {
        const date = row.actual || row.expected
        if (!row.name || !row.competence || !date || row.invalidActual || !Number.isFinite(row.amount)) {
          invalid++
          continue
        }
        const key = row.name.toLowerCase()
        let bank = banks.get(key)
        const source = row.source || [isOfx ? 'ofx' : 'csv', key, date, row.competence, row.amount, row.description].join('|')
        if (known.has(source)) {
          duplicate++
          continue
        }
        const since = [date, row.expected].filter(Boolean).sort()[0]
        if (bank && since < bank.since && !bank.new) {
          beforeOpening++
          continue
        }
        if (!bank) {
          bank = { id: crypto.randomUUID(), name: row.name, since, opening: 0, new: true }
          banks.set(key, bank)
        }
        if (bank.new && since < bank.since) bank.since = since
        known.add(source)
        const entry = { ...row, id: crypto.randomUUID(), account: bank.id, source, expected: row.expected || date }
        imported.push(entry)
      }
      const newCount = [...banks.values()].filter(bank => bank.new).length
      const summary = '<p>' + imported.length + ' disponíveis · ' + duplicate + ' já importados · ' + invalid + ' inválidos · ' +
        beforeOpening + ' anteriores à abertura</p>' + (newCount ? '<p>' + newCount + ' novas contas serão criadas com saldo inicial zero.</p>' : '') +
        '<div class="scroll"><table><thead><tr><th>Descrição</th><th>Valor</th></tr></thead><tbody>' + imported.slice(0, 8).map(row =>
          '<tr><td>' + escape(row.description) + '</td><td>' + money(row.amount) + '</td></tr>').join('') + '</tbody></table></div>'
      if (!imported.length) throw new Error('Nenhum lançamento disponível para importar. ' + duplicate + ' já importados, ' +
        invalid + ' inválidos e ' + beforeOpening + ' anteriores à abertura.')
      openForm('Revisar importação', summary, 'Confirmar importação', () => {
        const usedAccounts = new Set(imported.map(row => row.account))
        const newAccounts = [...banks.values()].filter(bank => bank.new && usedAccounts.has(bank.id))
          .map(({ new: _, ...bank }) => bank)
        const nextData = {
          ...data, accounts: [...data.accounts, ...newAccounts],
          rows: isOfx ? data.rows : [...data.rows, ...imported],
          statement: isOfx ? [...data.statement, ...imported] : data.statement
        }
        writeData(nextData)
        Object.assign(data, nextData)
        account = ''
        year = Math.max(...imported.map(row => +row.competence.slice(0, 4)))
        status = 'unknown'
        movementView = isOfx ? 'statement' : 'rows'
        statementStatus = 'pending'
        statementMonth = ''
        statementQuery = ''
        movementQuery = ''
        page = 0
        dialog.close()
        location.hash = 'movimentos'
        render()
        announce(imported.length + (isOfx ? ' itens enviados para conciliação.' : ' lançamentos importados.'))
      })
    })
}

app.addEventListener('toggle', event => {
  const menu = event.target
  if (!menu.open || !menu.matches('.category-picker details')) return
  app.querySelectorAll('.category-picker details[open]').forEach(other => {
    if (other !== menu) other.open = false
  })
  menu.querySelector('input').focus()
}, true)

document.addEventListener('click', event => {
  if (event.target.closest('.category-picker, dialog')) return
  app.querySelectorAll('.category-picker details[open]').forEach(menu => { menu.open = false })
})

app.addEventListener('keydown', event => {
  const menu = event.target.closest('.category-picker details[open]')
  if (menu && event.key === 'Escape') {
    menu.open = false
    menu.querySelector('summary').focus()
  }
})

app.addEventListener('submit', event => {
  const form = event.target
  if (!form.matches('.planner-editor')) return
  event.preventDefault()
  const entry = data.statement.find(item => item.id === form.dataset.entry)
  const row = entry.rowId ? data.rows.find(item => item.id === entry.rowId) : suggestedMovement(entry)
  try {
    saveMovement(new FormData(form), row, entry, event.submitter?.value === 'reconcile')
    plannerDrafts.delete(entry.id)
  } catch (error) {
    form.querySelector('.error').textContent = error.message
  }
})

app.addEventListener('change', event => {
  const editor = event.target.closest('.planner-editor')
  if (editor) {
    const { name, value } = event.target
    if (name === 'category' || name === 'description' || name === 'competence') {
      const id = editor.dataset.entry
      plannerDrafts.set(id, { ...plannerDrafts.get(id), [name]: value })
    }
    return
  }
  const { id, value } = event.target
  if (id === 'statement-query' || id === 'movement-search') return
  if (id === 'statement-status') statementStatus = value
  if (id === 'statement-month') statementMonth = value
  if (id === 'year') year = +value
  if (id === 'account') account = value
  if (id === 'month') month = value
  if (id === 'status') status = value
  if (id === 'av') showAv = value === 'yes'
  page = 0
  render()
  document.getElementById(id)?.focus()
})
app.addEventListener('input', event => {
  const { id, value } = event.target
  const menu = event.target.closest('.category-menu')
  if (menu) {
    const query = searchText(value)
    const options = menu.querySelectorAll('.category-options button')
    for (const option of options) option.hidden = !searchText(option.textContent).includes(query)
    menu.querySelector('p').hidden = [...options].some(option => !option.hidden)
    return
  }
  if (id !== 'statement-query' && id !== 'movement-search') return
  page = 0
  const results = document.querySelector('#movement-results')
  if (id === 'statement-query') {
    editingEntry = ''
    statementQuery = value
    results.innerHTML = reconciliationList()
  } else {
    movementQuery = value
    const rows = data.rows.filter(row => !account || row.account === account)
    results.innerHTML = movementTable(rows)
  }
})
app.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  if (!target) return
  const { action, id } = target.dataset
  switch (action) {
    case 'movement-view':
      movementView = id
      page = 0
      render()
      app.querySelector('[aria-pressed="true"]')?.focus()
      break
    case 'select-category': selectCategory(target.closest('.category-picker'), id); break
    case 'add-category': addCategoryForm(target.closest('.category-picker')); break
    case 'link-statement': statementForm(id); break
    case 'undo-reconciliation': undoReconciliationForm(id); break
    case 'edit-planner':
    case 'cancel-planner':
      if (action === 'cancel-planner') plannerDrafts.delete(editingEntry)
      editingEntry = action === 'edit-planner' ? id : ''
      document.querySelector('#movement-results').innerHTML = reconciliationList()
      app.querySelector('.planner-editor [name="description"]')?.focus()
      break
    case 'archive-statement': archiveStatement(id, true); break
    case 'restore-statement': archiveStatement(id, false); break
    case 'new': movementForm(); break
    case 'edit': movementForm(data.rows.find(row => row.id === id)); break
    case 'account': accountForm(); break
    case 'delete-account': deleteAccountForm(id); break
    case 'reset-data': resetDataForm(); break
    case 'edit-account': accountForm(data.accounts.find(item => item.id === id)); break
    case 'transfer': transferForm(); break
    case 'import': importForm(); break
    case 'view-account':
      movementView = 'rows'
      account = id
      status = ''
      movementQuery = ''
      if (location.hash === '#movimentos') render()
      else location.hash = 'movimentos'
      break
    case 'previous': page = Math.max(0,page - 1); render(); break
    case 'next': page++; render(); break
  }
})
dialog.addEventListener('click', event => {
  if (event.target.closest('[data-action="close"]')) dialog.close()
})
window.addEventListener('hashchange', () => { page = 0; render() })
render()
