export const importer = {
  title: "Importar extrato",
  chooseAccount: "De qual conta é este extrato?",
  chooseFile: "Escolher arquivo do extrato",
  formats: "Aceitamos OFX, CSV e PDF (até 5 MB).",
  howTo:
    "No app ou site do seu banco, procure “Extrato” e baixe em OFX (melhor), CSV ou PDF.",
  uploading: "Lendo o extrato…",
  inProgress: "Extratos em andamento",
  continue: "Continuar de onde parei",
  linesLeft: (count: number) =>
    count === 1 ? "falta 1 lançamento" : `faltam ${count} lançamentos`,
  alreadyDone: "Este extrato já foi conferido. Nada novo para lançar.",
  uploaded: (created: number, handled: number) =>
    handled
      ? `${created} novos lançamentos (${handled} já conferidos antes)`
      : `${created} lançamentos para conferir`,
  progress: (current: number, total: number) => `${current} de ${total}`,
  question: "O que é isto?",
  suggestionBadge: "Sugestão",
  outgoing: "Saiu",
  incoming: "Entrou",
  actions: {
    EXPENSE: "Gasto",
    INCOME: "Entrada",
    SAVING: "Guardei na poupança",
    INVOICE_PAYMENT: "Pagamento do cartão",
    TRANSFER: "Transferência entre minhas contas",
    MATCH: "Já lancei",
    SKIP: "Pular",
  },
  description: "Descrição",
  category: "Categoria",
  chooseSavings: "Para qual poupança?",
  chooseAccount2: "Com qual conta?",
  chooseInvoice: "Qual fatura foi paga?",
  noInvoices: "Não há faturas em aberto.",
  noSavings: "Você ainda não tem uma poupança. Toque em \"+ Nova\" para criar uma.",
  matchWith: "Lançamento que você já fez",
  matchNone: "Não achei um lançamento igual. Escolha outra opção.",
  learn: "Fazer igual para os próximos parecidos",
  confirm: "Confirmar e ir para o próximo",
  previous: "Voltar ao anterior",
  undoLine: "Desfazer",
  alreadySaved: "Salvo. Para desfazer, exclua na planilha.",
  doneTitle: "Extrato conferido!",
  summary: {
    imported: "Lançados",
    matched: "Já existiam",
    skipped: "Pulados",
  },
  balanceTitle: "Conferindo o saldo",
  balanceStatement: "Saldo no extrato",
  balanceApp: "Saldo no aplicativo",
  balanceDifferent:
    "Os saldos estão diferentes. Pode haver lançamentos que faltam ou valores repetidos.",
  balanceOk: "Os saldos batem ✓",
  openSheet: "Ver na planilha",
  discard: "Parar e descartar o que falta",
  discardConfirm: "Descartar os lançamentos que ainda não foram conferidos?",
  warningInvoice: "O valor da fatura é diferente do valor no extrato.",
  reviewTitle: (count: number) =>
    count === 1 ? "1 lançamento para conferir" : `${count} lançamentos para conferir`,
  reviewHint:
    "A IA já sugeriu o que é cada um. Marque os que estão certos e aprove; toque em um para ajustar.",
  needsReview: "toque para ajustar",
  adjust: "Ajustar lançamento",
  selectAll: "Marcar todos",
  selectNone: "Desmarcar todos",
  selectedCount: (count: number) =>
    count === 1 ? "1 marcado" : `${count} marcados`,
  approve: (count: number) =>
    count ? `Aprovar ${count} ${count === 1 ? "lançamento" : "lançamentos"}` : "Marque o que quer aprovar",
  approved: (count: number) =>
    count === 1 ? "1 lançamento aprovado ✓" : `${count} lançamentos aprovados ✓`,
  skipped: "Lançamento ignorado",
  handled: (count: number) => `Já conferidos (${count})`,
} as const;
