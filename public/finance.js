export const categories = {
  sales: ['Receitas de vendas e serviços', 'receita'],
  taxes: ['Deduções da receita bruta', 'deducao'],
  costs: ['Custos operacionais', 'custo'],
  expenses: ['Despesas operacionais', 'despesa'],
  financial: ['Receitas e despesas financeiras', 'financeiro'],
  other: ['Outras receitas e despesas não operacionais', 'outros'],
  investments: ['Investimentos e empréstimos', 'investimento'],
  unknown: ['A classificar', 'pendente']
}

export const cashGroups = [
  { title: "3.01 Receitas de Vendas e de Serviços", side: 'income', group: 'sales', items: [
    ['services', "Receitas de Serviços"],
    ['productSales', "Receitas de Vendas"],
  ] },
  { title: "3.02 Receitas Financeiras", side: 'income', group: 'financial', items: [
    ['investmentIncome', "Rendimentos de Aplicações"],
  ] },
  { title: "3.03 Outras Receitas e Entradas", side: 'income', group: 'other', items: [
    ['bankLoanIn', "Empréstimos de Bancos", 'investments'],
    ['unidentifiedIncome', "Receitas a Identificar"],
    ['cashSalesIn', "Vendas em Dinheiro", 'sales'],
  ] },
  { title: "4.01 Impostos sobre Vendas e sobre Serviços", side: 'payment', group: 'taxes', items: [
    ['simples', "Simples Nacional - DAS"],
  ] },
  { title: "4.02 Despesas com Vendas e Serviços", side: 'payment', group: 'costs', items: [
    ['serviceMaterials', "Materiais Aplicados na Prestação de Serviços"],
    ['architectFees', "RT Arquitetos"],
    ['cashSalesOut', "Vendas em Dinheiro"],
  ] },
  { title: "4.03 Despesas com Salários e Encargos", side: 'payment', group: 'expenses', items: [
    ['bonusFirst', "13º Salário - 1ª Parcela"],
    ['bonusSecond', "13º Salário - 2ª Parcela"],
    ['fgts', "FGTS e Multa de FGTS"],
    ['vacation', "Férias"],
    ['payrollTax', "IRRF s/ Salários - DARF 0561"],
    ['awards', "Prêmios"],
    ['severance', "Rescisões"],
    ['salaries', "Salários"],
  ] },
  { title: "4.04 Despesas com Colaboradores", side: 'payment', group: 'expenses', items: [
    ['socialBenefit', "Benefício Social"],
    ['occupationalManagement', "Gestao Ocupacional"],
    ['lifeInsurance', "Seguro de Vida"],
    ['uniforms', "Uniformes"],
    ['transit', "Vale-Transporte"],
  ] },
  { title: "4.05 Despesas Administrativas", side: 'payment', group: 'expenses', items: [
    ['kitchen', "Copa e Cozinha"],
    ['creditCard', "Fatura Cartão de Crédito"],
    ['accounting', "Honorários Contábeis"],
    ['equipmentMaintenance', "Manutenção de Equipamentos"],
    ['stationery', "Materiais de Escritório"],
    ['telecom', "Telefonia e Internet"],
  ] },
  { title: "4.06 Despesas Comerciais", side: 'payment', group: 'expenses', items: [
    ['abcPrime', "Abc Prime"],
    ['apps', "Aplicativos"],
    ['gifts', "Brindes para Clientes"],
    ['cadn', "CADN"],
    ['events', "Eventos"],
    ['socialMedia', "Facebook/Instagram"],
  ] },
  { title: "4.07 Despesas com Imóvel", side: 'payment', group: 'expenses', items: [
    ['rent', "Aluguel"],
    ['electricity', "Energia Elétrica"],
    ['buildingMaintenance', "Manutenção Predial"],
    ['propertyInsurance', "Seguro de Imóveis"],
    ['water', "Água e Saneamento"],
  ] },
  { title: "4.09 Despesas com Diretoria", side: 'payment', group: 'expenses', items: [
    ['directorPay', "Pró-labore"],
  ] },
  { title: "4.10 Despesas Financeiras", side: 'payment', group: 'financial', items: [
    ['bankFees', "Tarifas Bancárias"],
  ] },
  { title: "5.01 Bens Imobilizados da Empresa", side: 'payment', group: 'investments', items: [
    ['machinery', "Máquinas, Equipamentos e Instalações Industriais"],
    ['software', "Software / Licença de Uso"],
  ] },
  { title: "5.02 Empréstimos e Financiamentos", side: 'payment', group: 'investments', items: [
    ['bankLoanOut', "Empréstimos de Bancos"],
    ['overdraftInterest', "Juros Conta Garantida", 'financial'],
  ] },
  { title: null, side: 'payment', group: 'expenses', items: [
    ['freightHelper', "frete ajudante"],
    ['freight', "Fretes pagos"],
    ['occupationalHealth', "Saúde Ocupacional"],
  ] },
]

export const cashCategories = cashGroups.flatMap(({ title, side, group, items }) =>
  items.map(([id, name, dreGroup]) => ({ id, name, side, title, group: dreGroup || group })))

export function cashCategoryFor(name, amount) {
  const side = amount < 0 ? 'payment' : 'income'
  const label = name.trim().toLocaleLowerCase('pt-BR')
  return cashCategories.find(item => item.side === side && item.name.toLocaleLowerCase('pt-BR') === label)
}

export const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export const monthKey = (year, index) => year + '-' + String(index + 1).padStart(2, '0')
export const sum = (rows, predicate = () => true) =>
  rows.reduce((total, row) => total + (predicate(row) ? row.amount : 0), 0)

export function demo() {
  const accounts = [
    { id: 'main', name: 'Conta operacional', opening: 1700000, since: '2026-01-01' },
    { id: 'reserve', name: 'Conta reserva', opening: 300000, since: '2026-01-01' }
  ]
  const rows = []
  const income = [25400, 28400, 27200, 30300, 31400, 32100, 32000, 31000, 35000, 32000, 35000, 39000]
  const expense = [20800, 22200, 22400, 24500, 25900, 25800, 24000, 25000, 25000, 26000, 27000, 28000]
  for (let i = 0; i < 12; i++) {
    const month = monthKey(2026, i)
    const date = month + '-15'
    const actual = i < 6 ? date : ''
    const common = { account: 'main', competence: date, expected: date, actual }
    rows.push(
      { ...common, id: 'sale' + i, description: 'Receitas de vendas', category: 'sales', amount: income[i] * 100 },
      { ...common, id: 'cost' + i, description: 'Fornecedores', category: 'costs', amount: -expense[i] * 35 },
      { ...common, id: 'expense' + i, description: 'Despesas do mês', category: 'expenses', amount: -expense[i] * 65 }
    )
  }
  const statement = [
    { id: 'demo-bank-fee', account: 'main', description: 'Débito de fornecedor', amount: rows[1].amount, actual: rows[1].actual },
    {
      id: 'demo-bank-pix', account: 'main', description: 'Recebimento via Pix',
      memo: 'Cliente Horizonte · Pagamento da nota fiscal 358', reference: '00078421',
      amount: 125000, actual: '2026-01-18'
    }
  ]
  const phoneBills = [18990, 19500, 19990, 20990]
  phoneBills.forEach((amount, index) => {
    const actual = monthKey(2026, index) + '-10'
    const entry = {
      id: 'demo-phone-' + index, account: 'main', description: 'Pagamento Conecta Telecom',
      memo: 'Fatura ' + (1200 + index), amount: -amount, actual
    }
    if (index < phoneBills.length - 1) {
      entry.rowId = 'phone-' + index
      entry.reconciliation = { createdFromStatement: true }
      rows.push({
        id: entry.rowId, account: entry.account, description: entry.description, amount: entry.amount,
        actual, expected: actual, competence: actual, category: 'telecom', statementId: entry.id
      })
    }
    statement.push(entry)
  })
  return { accounts, rows, statement }
}

export function cashPeriods(accounts, rows, year, field) {
  const known = new Map(accounts.map(account => [account.id, account.since]))
  const eligible = rows.filter(row => row[field] && known.has(row.account) && row[field] >= known.get(row.account))
  const start = monthKey(year, 0)
  let balance = accounts.reduce((total, account) => total + (account.since < start ? account.opening : 0), 0)
  balance += sum(eligible, row => row[field] < start)
  return months.map((_, index) => {
    const month = monthKey(year, index)
    const current = eligible.filter(row => row[field].startsWith(month))
    const opening = accounts.reduce((total, account) => total + (account.since.startsWith(month) ? account.opening : 0), 0)
    const income = sum(current, row => !row.transfer && row.amount > 0)
    const payment = sum(current, row => !row.transfer && row.amount < 0)
    const transfer = sum(current, row => row.transfer)
    const previous = balance
    balance += opening + income + payment + transfer
    return { previous, opening, income, payment, transfer, balance, rows: current }
  })
}

export function cashReportRows(planned, realized, categoryNames = new Map()) {
  const periods = planned.flatMap((period, index) => [period, realized[index]])
  const details = periods.map(period => {
    const income = new Map()
    const payment = new Map()
    let incoming = 0, outgoing = 0
    for (const row of period.rows) {
      if (row.transfer) {
        if (row.amount > 0) incoming += row.amount
        else outgoing += row.amount
        continue
      }
      const amounts = row.amount < 0 ? payment : income
      amounts.set(row.category, (amounts.get(row.category) || 0) + row.amount)
    }
    return { ...period, incomeByCategory: income, paymentByCategory: payment, incoming, outgoing }
  })

  const rows = []
  function add(name, style, get, showTotal = true) {
    const values = details.map(get)
    const total = offset => showTotal ? values.reduce((sum, value, index) =>
      index % 2 === offset ? sum + value : sum, 0) : null
    rows.push({ name, style, values: [...values, total(0), total(1)] })
  }

  function addCategories(side) {
    const groups = cashGroups.filter(group => group.side === side)
    const key = side === 'income' ? 'incomeByCategory' : 'paymentByCategory'
    const included = new Set()
    for (const group of groups) {
      if (group.title) {
        add(group.title, 'group', period => group.items.reduce((total, [id]) =>
          total + (period[key].get(id) || 0), 0))
      }
      for (const [id, name] of group.items) {
        included.add(id)
        add(name, group.title ? 'child' : '', period => period[key].get(id) || 0)
      }
    }
    // Categorias personalizadas, antigas e ainda não classificadas também compõem o total.
    for (const period of details) {
      for (const id of period[key].keys()) {
        if (included.has(id)) continue
        included.add(id)
        add(categoryNames.get(id) || categories.unknown[0], '', item => item[key].get(id) || 0)
      }
    }
  }

  add('Saldo do Mês Anterior', 'group', period => period.previous, false)
  add('Total de Recebimentos', 'total', period => period.income + period.opening)
  addCategories('income')
  add('Saldo Inicial', '', period => period.opening)
  add('Total de Pagamentos', 'total', period => period.payment)
  addCategories('payment')
  add('Geração de Caixa do Período', 'total', period => period.opening + period.income + period.payment)
  add('Total de Transferências', 'group', period => period.transfer)
  add('Transferência de Entrada', 'child', period => period.incoming)
  add('Transferência de Saída', 'child', period => period.outgoing)
  add('Saldo Final de Caixa', 'total', period => period.balance, false)
  return rows
}

export function parseMoney(value) {
  let text = String(value).trim()
  if (text.includes(',')) text = text.replaceAll('.', '').replace(',', '.')
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(text)) return NaN
  const cents = Math.round(Number(text) * 100)
  return Number.isSafeInteger(cents) ? cents : NaN
}

export function dateKey(value = '') {
  const text = value.trim()
  if (!text) return ''
  const br = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/.exec(text)
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]|$)/.exec(text)
  const ofx = /^(\d{4})(\d{2})(\d{2})(?=\d|\[|$)/.exec(text)
  const date = br ? [br[3], br[2], br[1]].join('-') : (iso || ofx)?.slice(1, 4).join('-')
  if (!date) return ''
  const parsed = new Date(date)
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date ? date : ''
}

function csvTable(text) {
  const header = text.split(/\r?\n/, 1)[0]
  const separator = header.includes(';') ? ';' : ','
  const rows = []
  let row = [], value = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (char === separator || char === '\n')) {
      row.push(value.replace(/\r$/, ''))
      value = ''
      if (char === '\n') {
        rows.push(row)
        row = []
      }
    } else value += char
  }
  if (quoted) throw new Error('O CSV contém um campo com aspas sem fechamento.')
  if (row.length || value) rows.push([...row, value.replace(/\r$/, '')])
  return rows
}

export function parseCsv(text) {
  const [headers, ...rows] = csvTable(text.replace(/^\uFEFF/, ''))
  if (!headers || !['valor', 'tipo', 'data_de_competencia', 'conta_financeira'].every(name => headers.includes(name))) {
    throw new Error('Selecione um CSV de lançamentos exportado do Conta Azul.')
  }
  return rows.filter(row => row.some(Boolean)).map(row => {
    const cell = Object.fromEntries(headers.map((key, i) => [key, row[i] || '']))
    const type = cell.tipo.trim().toUpperCase()
    const amount = Math.abs(parseMoney(cell.valor)) * (type === 'EXPENSE' ? -1 : 1)
    const actual = dateKey(cell.data_de_quitacao)
    return {
      source: cell.id ? 'csv:' + cell.id : '',
      name: cell.conta_financeira.trim(), amount: ['EXPENSE', 'REVENUE'].includes(type) ? amount : NaN,
      competence: dateKey(cell.data_de_competencia), expected: dateKey(cell.data_de_pagamento_esperada) || dateKey(cell.data_de_vencimento),
      actual, invalidActual: Boolean(cell.data_de_quitacao?.trim() && !actual),
      description: cell.descricao?.trim() || 'Lançamento importado',
      category: cashCategoryFor(cell.categoria || '', amount)?.id || 'unknown',
      originalCategory: cell.categoria?.trim() || ''
    }
  })
}

export function parseOfx(text, name) {
  const entries = [...text.matchAll(/<STMTTRN>\s*([\s\S]*?)<\/STMTTRN>/gi)]
  if (!entries.length) throw new Error('Nenhuma movimentação bancária foi encontrada no OFX.')
  return entries.map(([, entry]) => {
    const field = tag => new RegExp('<' + tag + '>([^<\r\n]+)', 'i').exec(entry)?.[1].trim() || ''
    const date = dateKey(field('DTPOSTED'))
    const fitId = field('FITID')
    const memo = field('MEMO')
    const description = field('NAME') || memo || 'Movimentação bancária'
    return {
      source: fitId ? 'ofx:' + name + ':' + fitId : '',
      name, amount: parseMoney(field('TRNAMT')), competence: date, expected: date, actual: date,
      description, memo: memo === description ? '' : memo,
      reference: field('REFNUM') || field('CHECKNUM'), category: 'unknown'
    }
  })
}

export function withoutAccount(data, id) {
  const transfers = new Set(data.rows.filter(row => row.account === id && row.transfer).map(row => row.transfer))
  return {
    ...data,
    ...(data.statement ? { statement: data.statement.filter(entry => entry.account !== id) } : {}),
    accounts: data.accounts.filter(account => account.id !== id),
    rows: data.rows.filter(row => row.account !== id && !transfers.has(row.transfer))
  }
}

const genericWords = new Set([
  'pix', 'ted', 'doc', 'pagamento', 'pago', 'recebimento', 'recebido', 'transferencia', 'credito',
  'debito', 'boleto', 'fatura', 'bancario', 'bancaria', 'banco', 'movimentacao', 'lancamento',
  'cartao', 'compra', 'cliente', 'fornecedor', 'favorecido', 'fav', 'enviado', 'enviada', 'via',
  'para', 'por', 'com', 'conta', 'referente', 'mensal', 'parcela', 'tarifa', 'servico', 'servicos',
  'ltda', 'eireli', 'mei', 'cnpj', 'cpf', 'ref', 'data', 'valor', 'dinheiro', 'deposito', 'online',
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro',
  'outubro', 'novembro', 'dezembro'
])

function statementWords(entry) {
  const text = [entry.description, entry.memo].filter(Boolean).join(' ')
    .normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
  return new Set((text.match(/[a-z]{3,}/g) || []).filter(word => !genericWords.has(word)))
}

function similarStatement(words, other) {
  if (!words.size || !other.size) return false
  let common = 0
  for (const word of words) if (other.has(word)) common++
  if (common === 1) return words.size === 1 && other.size === 1
  return common >= 2 && common / Math.max(words.size, other.size) >= 0.6
}

export function categoryHistory(data) {
  const rows = new Map(data.rows.map(row => [row.id, row]))
  const history = new Map()
  for (const entry of data.statement) {
    const row = rows.get(entry.rowId)
    if (!row || row.statementId !== entry.id || entry.archived || !row.category || row.category === 'unknown') continue
    const words = statementWords(entry)
    if (!words.size) continue
    const items = history.get(entry.account) || []
    items.push({ entry, category: row.category, words })
    history.set(entry.account, items)
  }
  return history
}

export function suggestCategory(entry, history) {
  if (entry.rowId || entry.archived || !entry.amount) return { matches: [] }
  const words = statementWords(entry)
  const month = entry.actual.slice(0, 7)
  const matches = new Map()
  for (const item of history.get(entry.account) || []) {
    const previous = item.entry
    const previousMonth = previous.actual.slice(0, 7)
    if (previousMonth >= month || Math.sign(previous.amount) !== Math.sign(entry.amount)) continue
    if (!similarStatement(words, item.words)) continue
    const match = matches.get(item.category) || { category: item.category, count: 0, months: new Set(), similarAmounts: 0 }
    match.count++
    match.months.add(previousMonth)
    if (Math.abs(previous.amount - entry.amount) <= Math.abs(entry.amount) * 0.1) match.similarAmounts++
    matches.set(item.category, match)
  }
  const ranked = [...matches.values()].sort((a, b) =>
    b.months.size - a.months.size || b.count - a.count || b.similarAmounts - a.similarAmounts)
  const selected = ranked.length === 1 && ranked[0].months.size >= 2 ? ranked[0].category : undefined
  return { matches: ranked, selected }
}

export function reconciliationCandidates(rows, entry) {
  return rows.filter(row => !row.transfer && !row.statementId && row.account === entry.account &&
    row.amount === entry.amount && (!row.actual || row.actual === entry.actual))
}

export function reconcileStatement(data, entryId, rowId, details) {
  const entry = data.statement.find(item => item.id === entryId && !item.archived && !item.rowId)
  if (!entry) throw new Error('Este item não está mais pendente.')
  const row = rowId ? reconciliationCandidates(data.rows, entry).find(item => item.id === rowId) : details
  if (!row) throw new Error('Selecione um lançamento disponível para conciliar.')
  const reconciliation = rowId ? { previousActual: row.actual || '' } : { createdFromStatement: true }
  const linked = {
    ...row, statementId: entry.id, account: entry.account, amount: entry.amount, actual: entry.actual
  }
  return {
    ...data,
    rows: rowId ? data.rows.map(item => item.id === rowId ? linked : item) : [...data.rows, linked],
    statement: data.statement.map(item => item.id === entryId ? { ...item, rowId: linked.id, reconciliation } : item)
  }
}

export function undoReconciliation(data, entryId) {
  const entry = data.statement.find(item => item.id === entryId && item.rowId)
  const row = data.rows.find(item => item.id === entry?.rowId && item.statementId === entryId)
  if (!entry || !row) throw new Error('A conciliação não está mais disponível.')

  const pending = { ...entry }
  delete pending.rowId
  delete pending.reconciliation
  const restored = { ...row, actual: entry.reconciliation?.previousActual ?? row.actual }
  delete restored.statementId
  return {
    ...data,
    statement: data.statement.map(item => item.id === entryId ? pending : item),
    rows: entry.reconciliation?.createdFromStatement
      ? data.rows.filter(item => item.id !== row.id)
      : data.rows.map(item => item.id === row.id ? restored : item)
  }
}
