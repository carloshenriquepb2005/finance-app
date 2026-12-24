export const reminders = {
  channel: "Lembretes financeiros",
  notificationTitle: "Você já pagou?",
  notificationBody: (description: string, amount: string) =>
    `“${description}” de ${amount}. Toque para confirmar o pagamento ou cancelar o lançamento.`,
  paidAction: "Já paguei",
  cancelAction: "Cancelar lançamento",
  dialogTitle: "Este pagamento foi feito?",
  dialogMessage: (description: string, amount: string, date: string) =>
    `“${description}” · ${amount}\nCombinado para ${date}.`,
  paid: "Sim, paguei",
  cancel: "Cancelar lançamento",
  later: "Lembrar depois",
  confirmedPaid: "Pagamento confirmado ✓",
  cancelled: "Lançamento cancelado",
} as const;
