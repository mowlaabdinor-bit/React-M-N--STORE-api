import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getProductById } from '../api/productService'
import {
  createProductQuestion,
  getProductQuestions,
  isAbortLikeError,
} from '../api/questionService'
import FavoriteButton from '../components/FavoriteButton'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { getDiscountInfo } from '../utils/pricing'
import {
  getCategoryVariantConfig,
  resolveVariantSelection,
} from '../utils/variants'

function formatQuestionDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  } catch {
    return ''
  }
}

function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { addToCart, getQuantity } = useCart()

  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedImage, setSelectedImage] = useState('')
  const [selectedVariant, setSelectedVariant] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)

  const [questions, setQuestions] = useState([])
  const [questionsLoading, setQuestionsLoading] = useState(true)
  const [questionsError, setQuestionsError] = useState('')
  const [questionForm, setQuestionForm] = useState({
    customerName: null,
    customerEmail: null,
    question: '',
  })
  const [submittingQuestion, setSubmittingQuestion] = useState(false)
  const [questionFeedback, setQuestionFeedback] = useState(null)

  const customerNameValue = questionForm.customerName ?? user?.name ?? ''
  const customerEmailValue = questionForm.customerEmail ?? user?.email ?? ''

  useEffect(() => {
    if (!justAdded) return
    const t = setTimeout(() => setJustAdded(false), 1500)
    return () => clearTimeout(t)
  }, [justAdded])

  useEffect(() => {
    const controller = new AbortController()
    async function loadDetail() {
      try {
        setLoading(true)
        setError(null)
        const data = await getProductById(id, { signal: controller.signal })
        setProduct(data)
        setSelectedImage(data.thumbnail)
        const config = getCategoryVariantConfig(data.category, data.title)
        setSelectedVariant(config.defaultValue)
        setQuantity(1)
      } catch (err) {
        if (!controller.signal.aborted && !isAbortLikeError(err)) {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }
    loadDetail()
    return () => controller.abort()
  }, [id])

  useEffect(() => {
    const controller = new AbortController()
    async function loadQuestions() {
      try {
        setQuestionsLoading(true)
        setQuestionsError('')
        const list = await getProductQuestions(id, {
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          setQuestions(list)
        }
      } catch (err) {
        if (controller.signal.aborted || isAbortLikeError(err, controller.signal)) {
          return
        }
        setQuestionsError(err.message || 'Sorular yüklenemedi.')
      } finally {
        if (!controller.signal.aborted) {
          setQuestionsLoading(false)
        }
      }
    }
    loadQuestions()
    return () => controller.abort()
  }, [id])

  const variantConfig = useMemo(
    () => getCategoryVariantConfig(product?.category, product?.title),
    [product?.category, product?.title],
  )

  const resolvedVariant = useMemo(
    () =>
      product ? resolveVariantSelection(product, selectedVariant) : null,
    [product, selectedVariant],
  )

  if (loading) return <Loader text="Ürün detayları yükleniyor..." />

  if (error || !product) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <p className="mb-4 rounded-lg bg-red-50 p-4 text-sm font-medium text-red-600">
            {error || 'Aradığınız ürün bulunamadı.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Geri Dön
            </button>
            <Link
              to="/"
              className="rounded-lg bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110"
            >
              Ana Sayfaya Dön
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const {
    title,
    description,
    price,
    discountPercentage,
    rating,
    stock,
    category,
    thumbnail,
    images,
  } = product

  const safePrice = Number(price ?? 0)
  const safeRating = Number(rating ?? 0)
  const activePrice = resolvedVariant ? Number(resolvedVariant.unitPrice ?? safePrice) : safePrice
  const activeMultiplier = resolvedVariant ? Number(resolvedVariant.multiplier ?? 1) : 1
  const { hasDiscount, discountRate, originalPrice } = getDiscountInfo(
    safePrice,
    discountPercentage,
  )
  const scaledOriginalPrice =
    originalPrice !== null ? originalPrice * activeMultiplier : null

  const isGrocery = variantConfig.type === 'grocery'
  const gallery = Array.from(new Set([thumbnail, ...(images || [])].filter(Boolean)))
  const inCart = getQuantity(product.id)
  const remainingStock = Math.max(0, Number(stock ?? 0) - inCart)
  const reachedLimit = Number(stock ?? 0) > 0 && remainingStock < activeMultiplier
  const safeQuantity = isGrocery
    ? 1
    : remainingStock > 0
      ? Math.min(Math.max(1, quantity), remainingStock)
      : 1

  const handleAddToCart = () => {
    if (!product || Number(stock ?? 0) <= 0 || reachedLimit) return
    const added = addToCart(product, safeQuantity, resolvedVariant?.variant)
    if (added) {
      setQuantity(1)
      setJustAdded(true)
    }
  }

  const handleQuestionSubmit = async (e) => {
    e.preventDefault()
    if (submittingQuestion) return

    setQuestionFeedback(null)
    setSubmittingQuestion(true)
    try {
      const created = await createProductQuestion({
        productId: product.id,
        productTitle: product.title,
        customerName: customerNameValue,
        customerEmail: customerEmailValue,
        question: questionForm.question,
      })
      setQuestions((prev) => [created, ...prev])
      setQuestionForm((prev) => ({
        ...prev,
        question: '',
      }))
      setQuestionFeedback({
        type: 'success',
        message: 'Sorunuz satıcıya iletildi. Yanıtlandığında burada görüntülenecektir.',
      })
    } catch (err) {
      setQuestionFeedback({
        type: 'error',
        message: err.message || 'Soru gönderilirken bir hata oluştu.',
      })
    } finally {
      setSubmittingQuestion(false)
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <button
        onClick={() => navigate(-1)}
        className="mb-6 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
      >
        ← Geri Dön
      </button>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">

        <div className="flex flex-col gap-4">
          <div className="relative flex h-96 items-center justify-center rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            {hasDiscount && (
              <span className="absolute left-4 top-4 rounded-lg bg-red-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                -%{discountRate}
              </span>
            )}
            <img
              src={selectedImage || thumbnail}
              alt={title}
              className="h-full w-full object-contain"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {gallery.map((imgUrl, index) => (
                <button
                  key={index}
                  onClick={() => setSelectedImage(imgUrl)}
                  className={`h-20 w-20 flex-shrink-0 rounded-lg border-2 bg-white p-1 transition ${
                    selectedImage === imgUrl
                      ? 'border-brand-orange'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-start">
          <span className="text-sm font-semibold uppercase tracking-wide text-brand-orange">
            {category}
          </span>

          <div className="mt-1 flex items-start justify-between gap-3">
            <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
            <FavoriteButton
              product={product}
              className="shrink-0 border border-gray-200"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-extrabold text-brand-navy">
              ${activePrice.toFixed(2)}
            </span>
            {isGrocery && resolvedVariant && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-gray-600">
                {resolvedVariant.variant} fiyatı (Birim fiyat: ${safePrice.toFixed(2)})
              </span>
            )}
            {hasDiscount && scaledOriginalPrice !== null && (
              <span className="text-lg font-medium text-gray-400 line-through">
                ${scaledOriginalPrice.toFixed(2)}
              </span>
            )}
            {hasDiscount && (
              <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-bold text-red-600">
                %{discountRate} İndirim
              </span>
            )}
            <span className="rounded-md bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-700">
              ★ {safeRating.toFixed(1)}
            </span>
          </div>

          <p className="mt-4 leading-relaxed text-gray-600">{description}</p>

          <div className="mt-6 space-y-4 border-t border-gray-200 pt-6">
            {variantConfig.type !== 'unit' && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-800">
                    {variantConfig.label} Seçimi:{' '}
                    <span className="text-brand-orange">
                      {resolvedVariant?.variant}
                    </span>
                  </span>
                  {isGrocery && (
                    <span className="text-xs text-gray-500">
                      Seçilen birime göre fiyat otomatik hesaplanır
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {variantConfig.options.map((opt) => {
                    const isSelected = resolvedVariant?.variant === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedVariant(opt.value)}
                        className={`cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                          isSelected
                            ? 'border-brand-orange bg-brand-orange/10 text-brand-orange ring-2 ring-brand-orange/20'
                            : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {opt.label}
                        {isGrocery && (
                          <span className="ml-1.5 text-xs font-medium text-gray-500">
                            (${(safePrice * opt.multiplier).toFixed(2)})
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <p className="text-sm font-medium text-gray-700">
              Stok Durumu:{' '}
              <span
                className={
                  stock > 0
                    ? 'font-semibold text-green-600'
                    : 'font-semibold text-red-600'
                }
              >
                {stock > 0 ? `${stock} ${variantConfig.stockUnit} stokta` : 'Tükendi'}
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {!isGrocery && stock > 0 && !reachedLimit && (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-700">
                    Adet:
                  </span>
                  <div className="flex items-center rounded-lg border border-gray-300 bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={safeQuantity <= 1}
                      aria-label="Adedi azalt"
                      className="cursor-pointer px-3 py-2 text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300"
                    >
                      −
                    </button>
                    <span className="min-w-9 text-center text-sm font-semibold text-gray-900">
                      {safeQuantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) => Math.min(remainingStock, q + 1))
                      }
                      disabled={safeQuantity >= remainingStock}
                      aria-label="Adedi artır"
                      className="cursor-pointer px-3 py-2 text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={stock === 0 || reachedLimit}
                className="w-full cursor-pointer rounded-lg bg-brand-orange px-6 py-3 font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-gray-300 sm:w-auto"
              >
                {stock === 0
                  ? 'Stokta yok'
                  : reachedLimit
                    ? 'Stok sınırına ulaşıldı'
                    : justAdded
                      ? '✓ Sepete eklendi'
                      : 'Sepete Ekle'}
              </button>
            </div>

            {inCart > 0 && (
              <p className="text-sm text-gray-500">
                Sepetinde bu üründen {inCart} {variantConfig.stockUnit} var.{' '}
                <Link
                  to="/cart"
                  className="font-medium text-brand-orange hover:underline"
                >
                  Sepete git →
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>

      <section
        aria-label="Satıcıya Soru Sor"
        className="mt-14 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-brand-navy sm:text-2xl">
              Satıcıya Soru Sor
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Ürün hakkında merak ettiklerinizi satıcıya doğrudan iletin.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-gray-700">
            {questions.length} Soru
          </span>
        </div>

        <div className="grid gap-8 lg:grid-cols-5">

          <form
            onSubmit={handleQuestionSubmit}
            noValidate
            className="space-y-4 rounded-xl border border-gray-100 bg-slate-50/70 p-5 lg:col-span-2"
          >
            <h3 className="text-sm font-bold uppercase tracking-wide text-brand-navy">
              Yeni Soru Gönder
            </h3>

            {questionFeedback && (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  questionFeedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {questionFeedback.message}
              </p>
            )}

            <div>
              <label
                htmlFor="qa-customer-name"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Adınız *
              </label>
              <input
                id="qa-customer-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={customerNameValue}
                onChange={(e) =>
                  setQuestionForm((prev) => ({
                    ...prev,
                    customerName: e.target.value,
                  }))
                }
                placeholder="Örn: Ahmet Yılmaz"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="qa-customer-email"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                E-posta (Opsiyonel)
              </label>
              <input
                id="qa-customer-email"
                type="email"
                maxLength={254}
                value={customerEmailValue}
                onChange={(e) =>
                  setQuestionForm((prev) => ({
                    ...prev,
                    customerEmail: e.target.value,
                  }))
                }
                placeholder="ornek@site.com"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="qa-question"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Sorunuz *
              </label>
              <textarea
                id="qa-question"
                rows={3}
                required
                minLength={10}
                maxLength={1000}
                value={questionForm.question}
                onChange={(e) =>
                  setQuestionForm((prev) => ({
                    ...prev,
                    question: e.target.value,
                  }))
                }
                placeholder="Beden, garanti, teslimat veya ürün özellikleri hakkında sorunuzu yazın..."
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingQuestion}
              className="w-full cursor-pointer rounded-lg bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-navy/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingQuestion ? 'Gönderiliyor...' : 'Soruyu Gönder'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-3">
            {questionsLoading ? (
              <p className="text-sm text-gray-500">Sorular yükleniyor...</p>
            ) : questionsError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                {questionsError}
              </p>
            ) : questions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 bg-slate-50/50 p-8 text-center">
                <p className="text-sm font-medium text-gray-700">
                  Bu ürün için henüz soru sorulmamış.
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  İlk soruyu soldaki formdan satıcıya iletebilirsiniz.
                </p>
              </div>
            ) : (
              questions.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span className="font-semibold text-gray-800">
                        {item.customerName}
                      </span>
                      <span>•</span>
                      <span>{formatQuestionDate(item.createdAt)}</span>
                    </div>

                    {item.answer ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Yanıtlandı
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                        Yanıt bekleniyor
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm font-medium text-gray-900">
                    Soru: {item.question}
                  </p>

                  {item.answer && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-brand-navy">
                        <span>Satıcı Yanıtı</span>
                        {item.answeredBy && (
                          <span className="rounded bg-brand-navy/10 px-1.5 py-0.5 text-[11px] text-brand-navy">
                            {item.answeredBy}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-700">{item.answer}</p>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </main>
  )
}

export default ProductDetail
