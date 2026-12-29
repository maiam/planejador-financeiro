import assert from 'node:assert/strict'
import test from 'node:test'
import { cashPeriods, demo, parseCsv, parseOfx, withoutAccount, reconcileStatement } from '../public/finance.js'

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
