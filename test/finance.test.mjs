import assert from 'node:assert/strict'
import test from 'node:test'
import { categoryHistory, suggestCategory, cashCategories, cashPeriods, cashReportRows, demo, parseCsv, parseOfx, withoutAccount, reconcileStatement, undoReconciliation } from '../public/finance.js'

test('caixa usa a data esperada no previsto e a quitação no realizado', () => {
  const { accounts } = demo()
  const rows = [{
    account: accounts[0].id, amount: 12500, expected: '2026-01-31', actual: '2026-02-02'
  }]
  const planned = cashPeriods(accounts, rows, 2026, 'expected')
  const actual = cashPeriods(accounts, rows, 2026, 'actual')
  assert.equal(planned[0].income, 12500)
  assert.equal(actual[0].income, 0)
  assert.equal(actual[1].income, 12500)
  assert.equal(actual[1].previous, actual[0].balance)
})

test('transferência afeta as contas individuais e se anula no consolidado', () => {
  const { accounts } = demo()
  const rows = accounts.map(({ id }, index) => ({
    account: id, actual: '2026-01-31', amount: index ? 12500 : -12500, transfer: 'pair'
  }))
  const [combined] = cashPeriods(accounts, rows, 2026, 'actual')
  const [checking] = cashPeriods(accounts.slice(0, 1), rows, 2026, 'actual')
  assert.equal(combined.transfer, 0)
  assert.equal(combined.income, 0)
  assert.equal(combined.payment, 0)
  assert.equal(checking.transfer, -12500)
})

test('CSV preserva categoria de origem e interpreta valores e datas brasileiros', () => {
  const fields = 'id;valor;tipo;data_de_competencia;conta_financeira;descricao;categoria;data_de_quitacao'
  const [row] = parseCsv(fields + '\n7;1.234,56;EXPENSE;31/01/2026;Banco Exemplo;"Taxa; mensal";Tarifas;03/02/2026')
  assert.equal(row.source, 'csv:7')
  assert.equal(row.amount, -123456)
  assert.equal(row.description, 'Taxa; mensal')
  assert.equal(row.originalCategory, 'Tarifas')
  assert.equal(row.competence, '2026-01-31')
  assert.equal(row.actual, '2026-02-03')
})

test('OFX extrai data, valor e identificador bancário', () => {
  const [row] = parseOfx('<STMTTRN><DTPOSTED>20260131000000[-3:BRT]<TRNAMT>-21.35<FITID>Q1<NAME>Tarifa</STMTTRN>', 'Banco Exemplo')
  assert.equal(row.source, 'ofx:Banco Exemplo:Q1')
  assert.equal(row.actual, '2026-01-31')
  assert.equal(row.amount, -2135)
})

test('OFX preserva o histórico complementar e a referência com zeros à esquerda', () => {
  const [row] = parseOfx(
    '<STMTTRN><NAME>Pix recebido<MEMO>Pedido 123<REFNUM>00042<CHECKNUM>7</STMTTRN>',
    'Banco Exemplo'
  )
  assert.equal(row.description, 'Pix recebido')
  assert.equal(row.memo, 'Pedido 123')
  assert.equal(row.reference, '00042')
})

test('OFX usa o histórico como descrição e o número do documento como referência quando necessário', () => {
  const [row] = parseOfx('<STMTTRN><MEMO>Pagamento<CHECKNUM>0012</STMTTRN>', 'Banco Exemplo')
  assert.equal(row.description, 'Pagamento')
  assert.equal(row.memo, '')
  assert.equal(row.reference, '0012')
})

test('excluir conta remove as duas pontas de suas transferências', () => {
  const data = {
    accounts: [{ id: 'a' }, { id: 'b' }],
    rows: [
      { id: 'sale', account: 'a' },
      { id: 'out', account: 'a', transfer: 'pair' },
      { id: 'in', account: 'b', transfer: 'pair' },
      { id: 'keep', account: 'b' }
    ]
  }
  assert.deepEqual(withoutAccount(data, 'a'), {
    accounts: [{ id: 'b' }], rows: [{ id: 'keep', account: 'b' }]
  })
  assert.equal(data.rows.length, 4)
})

test('conciliar baixa o lançamento existente sem duplicar o caixa', () => {
  const row = { id: 'r', account: 'bank', amount: 1200, expected: '2026-01-08', actual: '' }
  const entry = { id: 'e', account: 'bank', amount: 1200, actual: '2026-01-09' }
  const data = { rows: [row], statement: [entry] }
  const next = reconcileStatement(data, 'e', 'r')
  assert.equal(next.rows.length, 1)
  assert.equal(next.rows[0].actual, entry.actual)
  assert.equal(next.rows[0].expected, row.expected)
  assert.equal(next.statement[0].rowId, row.id)
  assert.throws(() => reconcileStatement(next, 'e', 'r'))
  assert.equal(data.rows[0].actual, '')
})

test('excluir conciliação devolve o extrato aos pendentes e restaura a quitação anterior', () => {
  const entry = { id: 'e', account: 'bank', amount: 1200, actual: '2026-01-09', reference: '00042' }
  for (const actual of ['', entry.actual]) {
    const row = { id: 'r', account: 'bank', amount: 1200, expected: '2026-01-08', actual }
    const data = { rows: [row], statement: [entry] }
    const linked = reconcileStatement(data, 'e', 'r')
    const pending = undoReconciliation(linked, 'e')
    assert.deepEqual(pending, data)
    assert.equal(linked.statement[0].rowId, 'r')
    assert.throws(() => undoReconciliation(pending, 'e'))
    assert.equal(reconcileStatement(pending, 'e', 'r').rows.length, 1)
  }
})

test('excluir conciliação remove apenas o lançamento criado pelo extrato', () => {
  const entry = { id: 'e', account: 'bank', amount: 1200, actual: '2026-01-09' }
  const data = { rows: [{ id: 'other' }], statement: [entry] }
  const linked = reconcileStatement(data, 'e', null, { id: 'created', description: 'Pix' })
  assert.deepEqual(undoReconciliation(linked, 'e'), data)
})

test('conciliação antiga sem origem preserva o lançamento e a quitação', () => {
  const entry = { id: 'e', rowId: 'r', actual: '2026-01-09' }
  const row = { id: 'r', statementId: 'e', actual: entry.actual }
  const pending = undoReconciliation({ rows: [row], statement: [entry] }, 'e')
  assert.deepEqual(pending.rows, [{ id: 'r', actual: entry.actual }])
  assert.deepEqual(pending.statement, [{ id: 'e', actual: entry.actual }])
})

test('categorias com o mesmo nome são identificadas pelo tipo de lançamento do CSV', () => {
  const header = 'valor;tipo;data_de_competencia;conta_financeira;categoria'
  const lines = ['Vendas em Dinheiro', 'Empréstimos de Bancos'].flatMap(name =>
    ['REVENUE', 'EXPENSE'].map(type => '100,00;' + type + ';01/01/2026;Banco;' + name))
  const rows = parseCsv([header, ...lines].join('\n'))
  assert.equal(new Set(cashCategories.map(item => item.id)).size, 49)
  assert.deepEqual(rows.map(row => row.category), ['cashSalesIn', 'cashSalesOut', 'bankLoanIn', 'bankLoanOut'])
})

test('fluxo mensal separa categorias, saldos, geração de caixa e as duas pontas de transferências', () => {
  const accounts = [{ id: 'a', since: '2026-01-01', opening: 500 }]
  const base = { account: 'a', expected: '2026-01-15', actual: '2026-01-15' }
  const rows = [
    { ...base, category: 'productSales', amount: 3000, actual: '2026-02-01' },
    { ...base, category: 'cashSalesOut', amount: -1000 },
    { ...base, transfer: 'in', amount: 700 },
    { ...base, transfer: 'out', amount: -400 }
  ]
  const report = cashReportRows(cashPeriods(accounts, rows, 2026, 'expected'), cashPeriods(accounts, rows, 2026, 'actual'))
  const values = name => report.find(row => row.name === name).values
  assert.equal(report.length, 72)
  assert.deepEqual(values('Total de Recebimentos').slice(0, 4), [3500, 500, 0, 3000])
  assert.deepEqual(values('3.01 Receitas de Vendas e de Serviços').slice(-2), [3000, 3000])
  assert.deepEqual(values('4.02 Despesas com Vendas e Serviços').slice(-2), [-1000, -1000])
  assert.deepEqual(values('Geração de Caixa do Período').slice(0, 2), [2500, -500])
  assert.equal(values('Transferência de Entrada')[0], 700)
  assert.equal(values('Transferência de Saída')[0], -400)
  assert.equal(values('Total de Transferências')[0], 300)
  assert.deepEqual(values('Saldo Final de Caixa').slice(0, 4), [2800, -200, 2800, 2800])
  assert.deepEqual(values('Saldo Final de Caixa').slice(-2), [null, null])
})

test('fluxo inclui categorias personalizadas e lançamentos a classificar fora dos grupos padrão', () => {
  const accounts = [{ id: 'a', since: '2026-01-01', opening: 0 }]
  const rows = [
    { account: 'a', actual: '2026-01-01', category: 'custom', amount: -123 },
    { account: 'a', actual: '2026-01-01', category: 'unknown', amount: -456 }
  ]
  const periods = cashPeriods(accounts, rows, 2026, 'actual')
  const report = cashReportRows(periods, periods, new Map([['custom', 'Outros gastos']]))
  assert.equal(report.find(row => row.name === 'Outros gastos').values[0], -123)
  assert.equal(report.find(row => row.name === 'A classificar').values[0], -456)
  assert.equal(report.find(row => row.name === 'Total de Pagamentos').values[0], -579)
})

test('sugestão usa histórico conciliado da mesma conta em meses anteriores, mesmo com valores diferentes', () => {
  const data = demo()
  const entry = data.statement.find(item => item.id === 'demo-phone-3')
  const history = categoryHistory(data)
  const result = suggestCategory({ ...entry, description: 'PIX CONÉCTA TELECOM 845', amount: -31000 }, history)
  assert.equal(result.selected, 'telecom')
  assert.equal(result.matches[0].count, 3)
  for (const changes of [
    { account: 'reserve' }, { amount: 20990 }, { actual: '2026-01-25' }, { archived: true },
    { description: 'Pix enviado', memo: 'Fatura 746' }, { description: 'Pagamento Conecta Saúde' }
  ]) {
    assert.equal(suggestCategory({ ...entry, ...changes }, history).matches.length, 0)
  }
})

test('histórico conflitante mostra opções sem selecionar e ignora vínculos desfeitos', () => {
  const data = demo()
  const entry = data.statement.find(item => item.id === 'demo-phone-3')
  data.rows.find(row => row.id === 'phone-0').category = 'expenses'
  const result = suggestCategory(entry, categoryHistory(data))
  assert.equal(result.selected, undefined)
  assert.deepEqual(result.matches.map(item => item.category), ['telecom', 'expenses'])
  const updated = undoReconciliation(data, 'demo-phone-0')
  assert.equal(suggestCategory(entry, categoryHistory(updated)).selected, 'telecom')
  const oneMonth = undoReconciliation(updated, 'demo-phone-1')
  assert.equal(suggestCategory(entry, categoryHistory(oneMonth)).selected, undefined)
})

test('sugestão usa o complemento do extrato e ignora categorias pendentes e datas futuras', () => {
  const data = demo()
  const entry = data.statement.find(item => item.id === 'demo-phone-3')
  for (const item of data.statement.filter(item => item.id.startsWith('demo-phone-'))) {
    item.description = 'Pagamento Pix'
    item.memo = 'Conecta Telecom ' + item.id.slice(-1)
  }
  data.rows.find(item => item.id === 'phone-0').category = 'unknown'
  const result = suggestCategory(entry, categoryHistory(data))
  assert.equal(result.selected, 'telecom')
  assert.equal(result.matches[0].count, 2)
  assert.equal(suggestCategory({ ...entry, actual: '2026-03-20' }, categoryHistory(data)).selected, undefined)
})
