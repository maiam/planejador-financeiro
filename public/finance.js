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
    { id: 'demo-bank-pix', account: 'main', description: 'Recebimento via Pix', amount: 125000, actual: '2026-01-18' }
  ]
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
      category: 'unknown', originalCategory: cell.categoria?.trim() || ''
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
    return {
      source: fitId ? 'ofx:' + name + ':' + fitId : '',
      name, amount: parseMoney(field('TRNAMT')), competence: date, expected: date, actual: date,
      description: field('NAME') || field('MEMO') || 'Movimentação bancária', category: 'unknown'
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

export function reconciliationCandidates(rows, entry) {
  return rows.filter(row => !row.transfer && !row.statementId && row.account === entry.account &&
    row.amount === entry.amount && (!row.actual || row.actual === entry.actual))
}

export function reconcileStatement(data, entryId, rowId, details) {
  const entry = data.statement.find(item => item.id === entryId && !item.archived && !item.rowId)
  if (!entry) throw new Error('Este item não está mais pendente.')
  const row = rowId ? reconciliationCandidates(data.rows, entry).find(item => item.id === rowId) : details
  if (!row) throw new Error('Selecione um lançamento disponível para conciliar.')
  const linked = {
    ...row, statementId: entry.id, account: entry.account, amount: entry.amount, actual: entry.actual
  }
  return {
    ...data,
    rows: rowId ? data.rows.map(item => item.id === rowId ? linked : item) : [...data.rows, linked],
    statement: data.statement.map(item => item.id === entryId ? { ...item, rowId: linked.id } : item)
  }
}
