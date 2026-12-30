import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'

function assertSupabaseConfigured() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış.')
  }
}

export function isAbortLikeError(err, signal) {
  if (signal?.aborted) return true
  if (!err) return false
  if (err.name === 'AbortError') return true
  const msg = String(err.message || err.details || err).toLowerCase()
  return msg.includes('aborterror') || msg.includes('aborted')
}

function createAbortError() {
  return new DOMException('İstek iptal edildi', 'AbortError')
}

function normalizeQuestionRow(row) {
  return {
    id: row.id,
    productId: row.product_id,
    productTitle: row.product_title || '',
    customerName: row.customer_name || 'Müşteri',
    customerEmail: row.customer_email || '',
    question: row.question || '',
    answer: row.answer || '',
    answeredBy: row.answered_by || '',
    createdAt: row.created_at || new Date().toISOString(),
  }
}

function toProductIdValue(productId) {
  const num = Number(productId)
  return Number.isFinite(num) && String(productId).trim() !== '' ? num : productId
}

export async function getProductQuestions(productId, { signal } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return []
  }
  if (signal?.aborted) {
    throw createAbortError()
  }

  let query = supabase
    .from('public_product_questions')
    .select('id, product_id, product_title, customer_name, question, answer, answered_by, created_at')
    .eq('product_id', toProductIdValue(productId))
    .order('created_at', { ascending: false })

  if (signal) query = query.abortSignal(signal)

  let { data, error } = await query

  if (signal?.aborted) {
    throw createAbortError()
  }

  if (error && (error.code === 'PGRST205' || error.code === '42P01' || /public_product_questions/i.test(error.message || ''))) {
    let fallbackQuery = supabase
      .from('product_questions')
      .select('id, product_id, product_title, customer_name, question, answer, answered_by, created_at')
      .eq('product_id', toProductIdValue(productId))
      .order('created_at', { ascending: false })

    if (signal) fallbackQuery = fallbackQuery.abortSignal(signal)

    const fallbackResult = await fallbackQuery
    data = fallbackResult.data
    error = fallbackResult.error
  }

  if (signal?.aborted) {
    throw createAbortError()
  }

  if (error) {
    if (isAbortLikeError(error, signal)) {
      throw createAbortError()
    }
    throw new Error(`Ürün soruları yüklenemedi: ${error.message}`)
  }

  return (data || []).map(normalizeQuestionRow)
}

export async function createProductQuestion({
  productId,
  productTitle,
  customerName,
  customerEmail,
  question,
}) {
  assertSupabaseConfigured()

  const cleanName = String(customerName ?? '').trim()
  const cleanEmail = String(customerEmail ?? '').trim()
  const cleanQuestion = String(question ?? '').trim()

  if (!cleanName) {
    throw new Error('Lütfen adınızı girin.')
  }
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new Error('Adınız 2 ile 80 karakter arasında olmalıdır.')
  }
  if (cleanEmail && (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail) || cleanEmail.includes('..'))) {
    throw new Error('Lütfen geçerli bir e-posta adresi girin.')
  }
  if (!cleanQuestion) {
    throw new Error('Lütfen sorunuzu yazın.')
  }
  if (cleanQuestion.length < 10 || cleanQuestion.length > 1000) {
    throw new Error('Sorunuz 10 ile 1000 karakter arasında olmalıdır.')
  }

  const { error } = await supabase
    .from('product_questions')
    .insert([
      {
        product_id: toProductIdValue(productId),
        product_title: String(productTitle ?? '').trim(),
        customer_name: cleanName,
        customer_email: cleanEmail || null,
        question: cleanQuestion,
      },
    ])

  if (error) {
    throw new Error(`Sorunuz gönderilemedi: ${error.message}`)
  }

  return normalizeQuestionRow({
    id: crypto.randomUUID(),
    product_id: toProductIdValue(productId),
    product_title: String(productTitle ?? '').trim(),
    customer_name: cleanName,
    question: cleanQuestion,
    answer: '',
    answered_by: '',
    created_at: new Date().toISOString(),
  })
}

export async function getAllProductQuestions() {
  assertSupabaseConfigured()

  const { data, error } = await supabase
    .from('product_questions')
    .select('*')
    .order('created_at', { ascending: false })
    .range(0, 999)

  if (error) {
    throw new Error(`Sorular yüklenemedi: ${error.message}`)
  }

  return (data || []).map(normalizeQuestionRow)
}

export async function answerProductQuestion({ id, answer, answeredBy }) {
  assertSupabaseConfigured()

  const cleanAnswer = String(answer ?? '').trim()
  if (!cleanAnswer) {
    throw new Error('Lütfen yanıt metnini boş bırakmayın.')
  }
  if (cleanAnswer.length > 2000) {
    throw new Error('Yanıt metni en fazla 2000 karakter olabilir.')
  }

  const { data, error } = await supabase
    .from('product_questions')
    .update({
      answer: cleanAnswer,
      answered_by: String(answeredBy ?? 'Satıcı').trim() || 'Satıcı',
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw new Error(`Yanıt kaydedilemedi: ${error.message}`)
  }

  return normalizeQuestionRow(data)
}

export async function getMyAnsweredQuestions() {
  if (!isSupabaseConfigured || !supabase) {
    return []
  }

  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData?.session?.user) {
    return []
  }

  const { data, error } = await supabase.rpc('get_my_answered_questions')
  if (error) {
    const msg = String(error.message || '').toLowerCase()
    if (
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      msg.includes('could not find the function') ||
      msg.includes('does not exist')
    ) {
      return []
    }
    throw new Error(`Yanıtlanan sorular alınamadı: ${error.message}`)
  }

  return (data || []).map(normalizeQuestionRow)
}
