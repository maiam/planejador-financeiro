import { categories, months, monthKey, sum, demo, cashPeriods, parseCsv, parseOfx, parseMoney, withoutAccount, reconciliationCandidates, reconcileStatement } from './finance.js?v=4'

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
const categoryOptions = selected => selectOptions(Object.entries(categories).map(([id, cat]) => [id, cat[0]]), selected)
const label = (title, field) => '<label>' + title + field.replace(/^<(input|select)/, '<$1 aria-label="' + escape(title) + '"') + '</label>'
const button = (action, title, style = '') => '<button type="button" data-action="' + action + '" class="' + style + '">' + title + '</button>'
const card = (title, value) => '<div class="card"><span>' + title + '</span><strong>' + value + '</strong></div>'

function render() {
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
      label('Buscar no extrato', '<input type="search" id="statement-query" value="' + escape(statementQuery) + '" placeholder="Descrição ou valor">') : '') +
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
  const definitions = [
    ['Saldo do mês anterior','previous','group','first'],
    ['Saldo inicial','opening','','sum'],
    ['Recebimentos','income','group','sum'],
    ['Receitas de vendas e serviços', 'sales','child','sum'],
    ['Pagamentos','payment','group','sum'],
    ['Custos operacionais','costs','child','sum'],
    ['Despesas operacionais','expenses','child','sum'],
    ['Transferências','transfer','','sum'],
    ['Saldo final de caixa','balance','total','last']
  ]
  const rows = definitions.map(([name,key,style,total]) => {
    const get = period => period[key] ?? sum(period.rows, row => !row.transfer && row.category === key)
    const getTotal = periods => total === 'first' ? get(periods[0]) : total === 'last' ? get(periods.at(-1)) :
      periods.reduce((result, item) => result + get(item), 0)
    return { name, style, values: [...planned.flatMap((item,i) => [amount(get(item)), amount(get(realized[i]))]),
      amount(getTotal(planned)), amount(getTotal(realized))] }
  })
  return report('Fluxo mensal', [...months.map(name => name + ' ' + year), 'Total'], ['Previsto','Realizado'], rows)
}

function dreTable(rows) {
  const yearRows = rows.filter(row => !row.transfer && row.competence?.startsWith(String(year)))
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
    (!query || [entry.description, money(entry.amount)].some(value => value.toLocaleLowerCase('pt-BR').includes(query))))
    .sort((a, b) => b.actual.localeCompare(a.actual))
  const pageSize = 20
  const last = Math.max(0, Math.ceil(visible.length / pageSize) - 1)
  page = Math.min(page, last)
  const pairs = visible.slice(page * pageSize, (page + 1) * pageSize).map(entry => {
    const id = escape(entry.id)
    const bankName = data.accounts.find(bank => bank.id === entry.account)?.name
    const row = entry.rowId ? data.rows.find(item => item.id === entry.rowId) : suggestedMovement(entry)
    const state = entry.rowId ? '<span class="pill">Conciliado</span>' : entry.archived ? '<span class="pill">Arquivado</span>' :
      row ? '<span>Sugestão de vínculo</span><button class="primary" data-action="reconcile" data-id="' + id + '">Conciliar</button>' : ''
    const archive = entry.rowId ? '' : entry.archived ?
      '<button class="subtle" data-action="restore-statement" data-id="' + id + '">Restaurar</button>' :
      '<button class="subtle" data-action="archive-statement" data-id="' + id + '">Arquivar</button>'
    const left = reconciliationCard('Extrato bancário', entry, entry.actual, bankName, archive)
    const right = row ? reconciliationCard('Lançamento do planejador', row, row.actual || row.expected,
      categories[row.category]?.[0], '<button data-action="edit" data-id="' + escape(row.id) + '">Editar</button>' +
      (entry.rowId ? '' : '<button class="subtle" data-action="link-statement" data-id="' + id + '">Escolher outro</button>')) :
      '<article class="panel reconciliation-card"><h2>Lançamento do planejador</h2><div class="reconciliation-empty">' +
      '<strong>Nenhum lançamento correspondente</strong>' + (entry.archived ? '' :
        '<div class="actions"><button data-action="link-statement" data-id="' + id + '">Vincular lançamento</button>' +
        '<button class="primary" data-action="create-statement" data-id="' + id + '">Criar lançamento</button></div>') +
      '</div></article>'
    return '<section class="reconciliation-pair">' + left + '<div class="reconciliation-action">' + state + '</div>' + right + '</section>'
  }).join('')
  return (pairs || '<p class="panel">Nenhum item de extrato para os filtros selecionados.</p>') +
    (last ? '<div class="pagination">' + (page ? button('previous','Anterior','subtle') : '') +
      '<span>Página ' + (page + 1) + ' de ' + (last + 1) + '</span>' +
      (page < last ? button('next','Próxima','subtle') : '') + '</div>' : '')
}

function reconciliationCard(title, row, date, detail, actions) {
  const sign = row.amount < 0 ? 'negative' : 'positive'
  return '<article class="panel reconciliation-card"><h2>' + title + '</h2>' +
    '<div class="reconciliation-meta"><time datetime="' + escape(date) + '">' + formatDate(date) +
    '</time><strong class="' + sign + '">' + money(row.amount) + '</strong></div>' +
    '<div class="reconciliation-description"><strong>' + escape(row.description) + '</strong><span>' +
    escape(detail) + '</span></div>' + (actions ? '<footer class="actions">' + actions + '</footer>' : '') + '</article>'
}

function suggestedMovement(entry) {
  if (entry.archived || entry.rowId) return
  const exact = reconciliationCandidates(data.rows, entry).filter(row => (row.actual || row.expected) === entry.actual)
  if (exact.length === 1) return exact[0]
}

function statementForm(id, action) {
  const entry = data.statement.find(item => item.id === id && !item.rowId && !item.archived)
  if (!entry) return
  const context = '<p><strong>' + escape(entry.description) + '</strong> · ' + money(entry.amount) + ' · ' +
    formatDate(entry.actual) + '</p>'
  const complete = (rowId, details) => replaceData(reconcileStatement(data,id,rowId,details),'Lançamento conciliado.',false)
  if (action === 'create') {
    const fields = context + label('Descrição', '<input name="description" required maxlength="180" value="' +
      escape(entry.description) + '">') + label('Categoria', '<select name="category">' + categoryOptions('unknown') + '</select>') +
      dateField('Competência','competence',entry.actual,true)
    openForm('Criar lançamento do extrato', fields, 'Criar e conciliar', form => {
      const description = form.get('description').trim()
      if (!description) throw new Error('Informe a descrição do lançamento.')
      complete(null, { id: crypto.randomUUID(), description, category: form.get('category'),
        competence: form.get('competence'), expected: entry.actual })
    })
    return
  }
  if (action === 'suggestion') {
    const row = suggestedMovement(entry)
    if (!row) return
    openForm('Confirmar conciliação', context + '<p>Vincular ao lançamento <strong>' + escape(row.description) +
      '</strong>. A quitação usará a data do extrato.</p>', 'Confirmar conciliação', () => complete(row.id))
    return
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
  const name = categories[row.category][0]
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

function movementForm(row) {
  if (!data.accounts.length) {
    accountForm()
    return
  }
  const description = label('Descrição', '<input name="description" required maxlength="180" value="' + escape(row?.description) + '">')
  const type = label('Tipo', '<select name="type">' + selectOptions([['in','Receita'],['out','Despesa']], row?.amount < 0 ? 'out' : 'in') + '</select>')
  const value = label('Valor (R$)', '<input name="value" inputmode="decimal" required placeholder="0,00" value="' +
    (row ? (Math.abs(row.amount) / 100).toFixed(2).replace('.', ',') : '') + '">')
  const bank = label('Conta financeira', '<select name="account">' + accountOptions(row?.account || account) + '</select>')
  const classification = label('Categoria', '<select name="category">' + categoryOptions(row?.category || 'unknown') + '</select>')
  const fields = description + '<div class="fields">' + type + value + classification + bank +
    dateField('Competência','competence',row?.competence || today,true) +
    dateField('Pagamento esperado','expected',row?.expected || today,true) +
    dateField('Quitação (opcional)','actual',row?.actual) + '</div>'
  openForm(row ? 'Editar lançamento' : 'Novo lançamento', fields, 'Salvar lançamento', form => {
    const item = Object.fromEntries(form)
    const cents = parseMoney(item.value)
    const signedAmount = item.type === 'out' ? -cents : cents
    if (row?.statementId && (row.amount !== signedAmount || row.account !== item.account || row.actual !== item.actual)) {
      throw new Error('O valor, a conta e a quitação de um lançamento conciliado estão vinculados ao extrato.')
    }
    if (!(cents > 0) && !(cents === 0 && row?.amount === 0)) throw new Error('Informe um valor positivo em reais, com até duas casas decimais.')
    if (!item.description.trim()) throw new Error('Informe a descrição do lançamento.')
    checkOpening(item.account, item.actual, item.expected)
    const updated = {
      ...row, id: row?.id || crypto.randomUUID(), description: item.description.trim(), account: item.account,
      competence: item.competence, expected: item.expected, actual: item.actual, category: item.category,
      amount: signedAmount
    }
    if (row) data.rows[data.rows.indexOf(row)] = updated
    else data.rows.push(updated)
    finish('Lançamento salvo.')
  })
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

app.addEventListener('change', event => {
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
  if (id !== 'statement-query' && id !== 'movement-search') return
  page = 0
  const results = document.querySelector('#movement-results')
  if (id === 'statement-query') {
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
    case 'reconcile': statementForm(id, 'suggestion'); break
    case 'link-statement': statementForm(id, 'link'); break
    case 'create-statement': statementForm(id, 'create'); break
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
