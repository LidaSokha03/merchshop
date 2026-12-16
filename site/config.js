// Підключення до бази Supabase.
// Supabase → Project Settings → API (або Data API): скопіюйте Project URL і publishable (anon) key.
// Цей ключ публічний і безпечний для сайту: доступ обмежують правила RLS у базі.
window.MERCH_CONFIG = {
  url: "https://ksyxbqngpiklvgeyjcls.supabase.co",
  key: "sb_publishable_GdFE1dqPs6eZk-42XZFMyw_jvLKBZwQ",
  bucket: "merch",
  currency: "₴",
  // Реквізити для передплати (показуються покупцю на кроці оплати)
  payee: {
    name: "ФОП Гуменюк Марія Юріївна",
    iban: "UA613220010000026007380120222",
    code: "3559809709",
    bank: "АТ «УНІВЕРСАЛ БАНК»",
    mfo: "322001",
    bankCode: "21133352"
  },
  contactNote: "Після замовлення ми напишемо або зателефонуємо, щоб підтвердити замовлення."
};
