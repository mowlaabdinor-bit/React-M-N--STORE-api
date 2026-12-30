import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  ORDER_STATUS_OPTIONS,
  getAllOrders,
  subscribeToOrders,
  updateOrderStatus,
} from '../api/orderService'
import {
  createProduct,
  deleteProduct,
  getAdminProducts,
  seedSampleProducts,
  updateProduct,
  uploadProductImage,
} from '../api/productService'
import {
  answerProductQuestion,
  getAllProductQuestions,
} from '../api/questionService'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { isAdminUser } from '../utils/admin'

const LOCAL_PATH_RE = /^([a-zA-Z]:[\\/]|\\\\|file:\/\/)/i

function isValidHttpsUrl(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || LOCAL_PATH_RE.test(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

const isValidWebImageUrl = isValidHttpsUrl

const INITIAL_FORM = {
  title: '',
  brand: '',
  category: '',
  price: '',
  discountPercentage: '0',
  stock: '',
  rating: '4.5',
  description: '',
  thumbnail: '',
  extraImages: '',
}

const ORDER_BADGE_CLASSES = {
  Hazırlanıyor: 'border-amber-200 bg-amber-50 text-amber-700',
  Kargoda: 'border-blue-200 bg-blue-50 text-blue-700',
  'Teslim Edildi': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'İptal Edildi': 'border-red-200 bg-red-50 text-red-700',
  'Kısmen İptal Edildi': 'border-orange-200 bg-orange-50 text-orange-700',
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatCurrency(value) {
  return `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function KpiCard({ label, value, subtitle, accentClass, onClick, active }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 text-left shadow-sm transition ${
        onClick ? 'cursor-pointer hover:border-brand-orange/60 hover:shadow' : ''
      } ${active ? 'border-brand-orange ring-2 ring-brand-orange/20' : 'border-gray-200'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          {label}
        </span>
        <span className={`h-2.5 w-2.5 rounded-full ${accentClass}`} />
      </div>
      <p className="mt-3 text-2xl font-extrabold text-brand-navy sm:text-3xl">
        {value}
      </p>
      {subtitle && <p className="mt-1 text-xs text-gray-500">{subtitle}</p>}
    </Tag>
  )
}

function AdminDashboard({ user }) {
  const [activeTab, setActiveTab] = useState('products')
  const [products, setProducts] = useState([])
  const [productTotal, setProductTotal] = useState(0)
  const [orders, setOrders] = useState([])
  const [questions, setQuestions] = useState([])
  const [questionsError, setQuestionsError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [banner, setBanner] = useState(null)

  const [productSearch, setProductSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [onlyLowStock, setOnlyLowStock] = useState(false)

  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState('')
  const [updatingOrderId, setUpdatingOrderId] = useState(null)

  const [questionSearch, setQuestionSearch] = useState('')
  const [questionStatusFilter, setQuestionStatusFilter] = useState('all')
  const [answerDrafts, setAnswerDrafts] = useState({})
  const [savingQuestionId, setSavingQuestionId] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [formValues, setFormValues] = useState(INITIAL_FORM)
  const [formError, setFormError] = useState('')
  const [savingProduct, setSavingProduct] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deletingProduct, setDeletingProduct] = useState(false)

  const [seeding, setSeeding] = useState(false)

  const showBanner = useCallback((type, message) => {
    setBanner({ type, message })
  }, [])

  const loadDashboardData = useCallback(async () => {
    setRefreshing(true)
    setQuestionsError('')

    try {
      const [productsResult, ordersResult, questionsResult] = await Promise.all([
        getAdminProducts(),
        getAllOrders(),
        getAllProductQuestions().catch((err) => {
          setQuestionsError(err.message || 'Sorular yüklenemedi.')
          return []
        }),
      ])
      setProducts(productsResult.products)
      setProductTotal(productsResult.total)
      setOrders(ordersResult)
      setQuestions(questionsResult)
    } catch (err) {
      showBanner('error', err.message || 'Veriler yüklenirken hata oluştu.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [showBanner])

  useEffect(() => {
    const controller = new AbortController()

    Promise.all([
      getAdminProducts({ signal: controller.signal }),
      getAllOrders(),
      getAllProductQuestions().catch((err) => {
        if (!controller.signal.aborted) {
          setQuestionsError(err.message || 'Sorular yüklenemedi.')
        }
        return []
      }),
    ])
      .then(([productsResult, ordersResult, questionsResult]) => {
        if (controller.signal.aborted) return
        setProducts(productsResult.products)
        setProductTotal(productsResult.total)
        setOrders(ordersResult)
        setQuestions(questionsResult)
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        showBanner('error', err.message || 'Veriler yüklenirken hata oluştu.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [showBanner])

  useEffect(() => {
    const unsubscribe = subscribeToOrders({
      onChange: () => {
        getAllOrders()
          .then(setOrders)
          .catch((err) => {
            showBanner('error', err?.message || 'Siparişler yenilenemedi.')
          })
      },
    })
    return unsubscribe
  }, [showBanner])

  useEffect(() => {
    if (!modalOpen && !deleteTarget) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (deleteTarget && !deletingProduct) {
        setDeleteTarget(null)
      } else if (modalOpen && !savingProduct && !uploadingImage) {
        setModalOpen(false)
        setEditingProduct(null)
        setFormError('')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [modalOpen, deleteTarget, deletingProduct, savingProduct, uploadingImage])

  const categories = useMemo(() => {
    return Array.from(
      new Set(products.map((p) => p.category).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b))
  }, [products])

  const kpis = useMemo(() => {
    const criticalStockCount = products.filter(
      (p) => Number(p.stock ?? 0) < 5,
    ).length
    const totalRevenue = orders
      .filter((o) => o.status !== 'İptal Edildi')
      .reduce((sum, o) => sum + Number(o.totalAmount ?? 0), 0)

    return {
      totalProducts: Math.max(productTotal, products.length),
      totalOrders: orders.length,
      totalRevenue,
      criticalStockCount,
    }
  }, [products, productTotal, orders])

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    return products.filter((p) => {
      if (onlyLowStock && Number(p.stock ?? 0) >= 5) return false
      if (selectedCategory && p.category !== selectedCategory) return false
      if (!q) return true
      return (
        String(p.id).includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      )
    })
  }, [products, productSearch, selectedCategory, onlyLowStock])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return orders.filter((o) => {
      if (orderStatusFilter && o.status !== orderStatusFilter) return false
      if (!q) return true
      return (
        String(o.id).toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        (o.phone || '').toLowerCase().includes(q)
      )
    })
  }, [orders, orderSearch, orderStatusFilter])

  const unansweredQuestionsCount = useMemo(
    () => questions.filter((q) => !q.answer?.trim()).length,
    [questions],
  )

  const filteredQuestions = useMemo(() => {
    const search = questionSearch.trim().toLowerCase()
    return questions.filter((item) => {
      const hasAnswer = Boolean(item.answer?.trim())
      if (questionStatusFilter === 'pending' && hasAnswer) return false
      if (questionStatusFilter === 'answered' && !hasAnswer) return false
      if (!search) return true
      return (
        item.productTitle.toLowerCase().includes(search) ||
        String(item.productId).toLowerCase().includes(search) ||
        item.customerName.toLowerCase().includes(search) ||
        item.question.toLowerCase().includes(search)
      )
    })
  }, [questions, questionSearch, questionStatusFilter])

  const openCreateModal = () => {
    setEditingProduct(null)
    setFormValues(INITIAL_FORM)
    setFormError('')
    setModalOpen(true)
  }

  const openEditModal = (product) => {
    setEditingProduct(product)
    const extra = (product.images || [])
      .filter((url) => url && url !== product.thumbnail)
      .join(', ')

    setFormValues({
      title: product.title || '',
      brand: product.brand || '',
      category: product.category || '',
      price: String(product.price ?? ''),
      discountPercentage: String(product.discountPercentage ?? 0),
      stock: String(product.stock ?? 0),
      rating: String(product.rating ?? 4.5),
      description: product.description || '',
      thumbnail: product.thumbnail || '',
      extraImages: extra,
    })
    setFormError('')
    setModalOpen(true)
  }

  const closeProductModal = () => {
    if (savingProduct || uploadingImage) return
    setModalOpen(false)
    setEditingProduct(null)
    setFormError('')
  }

  const handleFieldChange = (e) => {
    const { name, value } = e.target
    setFormValues((prev) => ({ ...prev, [name]: value }))
  }

  const handleImageFileSelect = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setFormError('')
    setUploadingImage(true)
    try {
      const publicUrl = await uploadProductImage(file)
      setFormValues((prev) => ({ ...prev, thumbnail: publicUrl }))
    } catch (err) {
      setFormError(err.message || 'Görsel yüklenemedi.')
    } finally {
      setUploadingImage(false)
    }
  }

  const handleProductSubmit = async (e) => {
    e.preventDefault()
    if (savingProduct || uploadingImage) return

    const title = formValues.title.trim()
    const brand = formValues.brand.trim()
    const category = formValues.category.trim()
    const description = formValues.description.trim()
    const price = Number(formValues.price)
    const stock = Number(formValues.stock)
    const discountRaw = formValues.discountPercentage === '' ? 0 : Number(formValues.discountPercentage)
    const ratingRaw = formValues.rating === '' ? 4.5 : Number(formValues.rating)
    const thumbnail = formValues.thumbnail.trim()

    if (!title) {
      setFormError('Ürün adı zorunludur.')
      return
    }
    if (title.length < 2 || title.length > 150) {
      setFormError('Ürün adı 2 ile 150 karakter arasında olmalıdır.')
      return
    }
    if (brand.length > 80) {
      setFormError('Marka adı en fazla 80 karakter olabilir.')
      return
    }
    if (!category) {
      setFormError('Kategori alanı zorunludur.')
      return
    }
    if (category.length > 60) {
      setFormError('Kategori adı en fazla 60 karakter olabilir.')
      return
    }
    if (description.length > 2000) {
      setFormError('Açıklama en fazla 2000 karakter olabilir.')
      return
    }
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
      setFormError('Fiyat 0’dan büyük ve 1.000.000’dan küçük olmalıdır.')
      return
    }
    if (!Number.isFinite(stock) || !Number.isInteger(stock) || stock < 0 || stock > 1_000_000) {
      setFormError('Stok 0 ile 1.000.000 arasında bir tam sayı olmalıdır.')
      return
    }
    if (!Number.isFinite(discountRaw) || discountRaw < 0 || discountRaw > 99) {
      setFormError('İndirim oranı 0 ile 99 arasında olmalıdır.')
      return
    }
    if (!Number.isFinite(ratingRaw) || ratingRaw < 0 || ratingRaw > 5) {
      setFormError('Puan 0 ile 5 arasında olmalıdır.')
      return
    }
    if (!thumbnail) {
      setFormError('Görsel yükleyin veya harici bir görsel URL’si yapıştırın.')
      return
    }
    if (!isValidWebImageUrl(thumbnail)) {
      setFormError(
        'Ana görsel URL’si "https://" ile başlayan geçerli bir web adresi olmalıdır. Yerel dosya yolları kullanılamaz.',
      )
      return
    }

    const extraList = formValues.extraImages
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean)

    const invalidExtra = extraList.find((url) => !isValidHttpsUrl(url))
    if (invalidExtra) {
      setFormError(
        `Ek galeri görselleri yalnızca "https://" ile başlayan geçerli web URL’leri olmalıdır. Geçersiz değer: "${invalidExtra}"`,
      )
      return
    }

    const images = Array.from(new Set([thumbnail, ...extraList]))

    const payload = {
      title,
      brand,
      category,
      price,
      discountPercentage: discountRaw,
      stock,
      rating: ratingRaw,
      description,
      thumbnail,
      images,
    }

    setSavingProduct(true)
    setFormError('')
    try {
      if (editingProduct) {
        const updated = await updateProduct(editingProduct.id, payload)
        setProducts((prev) =>
          prev.map((item) => (item.id === editingProduct.id ? updated : item)),
        )
        showBanner('success', `"${updated.title}" ürünü güncellendi.`)
      } else {
        const created = await createProduct(payload)
        setProducts((prev) => [created, ...prev])
        setProductTotal((prev) => prev + 1)
        showBanner('success', `"${created.title}" kataloğa eklendi.`)
      }
      setModalOpen(false)
      setEditingProduct(null)
    } catch (err) {
      setFormError(err.message || 'Ürün kaydedilemedi.')
    } finally {
      setSavingProduct(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingProduct) return
    setDeletingProduct(true)
    try {
      await deleteProduct(deleteTarget.id)
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      setProductTotal((prev) => Math.max(0, prev - 1))
      showBanner('success', `"${deleteTarget.title}" ürünü silindi.`)
      setDeleteTarget(null)
    } catch (err) {
      showBanner('error', err.message || 'Ürün silinemedi.')
    } finally {
      setDeletingProduct(false)
    }
  }

  const handleSeedProducts = async () => {
    if (seeding) return
    setSeeding(true)
    try {
      const inserted = await seedSampleProducts(20)
      setProducts((prev) => [...inserted.reverse(), ...prev])
      setProductTotal((prev) => prev + inserted.length)
      showBanner(
        'success',
        `Kataloğa ${inserted.length} yeni örnek ürün başarıyla eklendi!`,
      )
    } catch (err) {
      showBanner('error', err.message || 'Örnek ürünler eklenemedi.')
    } finally {
      setSeeding(false)
    }
  }

  const handleOrderStatusChange = async (orderId, nextStatus) => {
    setUpdatingOrderId(orderId)
    try {
      const updated = await updateOrderStatus(orderId, nextStatus)
      setOrders((prev) =>
        prev.map((ord) => (ord.id === orderId ? updated : ord)),
      )
      showBanner(
        'success',
        `Sipariş #${orderId} durumu "${nextStatus}" olarak güncellendi.`,
      )
    } catch (err) {
      showBanner('error', err.message || 'Sipariş durumu güncellenemedi.')
    } finally {
      setUpdatingOrderId(null)
    }
  }

  const handleAnswerSubmit = async (questionItem) => {
    const draft = (
      answerDrafts[questionItem.id] !== undefined
        ? answerDrafts[questionItem.id]
        : questionItem.answer || ''
    ).trim()

    if (!draft) {
      showBanner('error', 'Lütfen yanıt metnini girin.')
      return
    }
    if (draft.length > 2000) {
      showBanner('error', 'Yanıt metni en fazla 2000 karakter olabilir.')
      return
    }

    setSavingQuestionId(questionItem.id)
    try {
      const updated = await answerProductQuestion({
        id: questionItem.id,
        answer: draft,
        answeredBy: user.name || user.email || 'Admin',
      })
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionItem.id ? updated : q)),
      )
      setAnswerDrafts((prev) => ({ ...prev, [questionItem.id]: updated.answer }))
      showBanner(
        'success',
        `"${questionItem.productTitle || `Ürün #${questionItem.productId}`}" sorusu yanıtlandı.`,
      )
    } catch (err) {
      showBanner('error', err.message || 'Yanıt kaydedilemedi.')
    } finally {
      setSavingQuestionId(null)
    }
  }

  if (loading) {
    return <Loader text="Admin paneli verileri yükleniyor..." />
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">

      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">
              Yönetim Paneli
            </h1>
            <span className="rounded-full bg-brand-orange/10 px-3 py-1 text-xs font-semibold text-brand-orange">
              Admin: {user.email}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Ürün kataloğunu, Supabase Storage görsellerini ve müşteri siparişlerini canlı olarak yönetin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboardData}
            disabled={refreshing}
            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
          >
            {refreshing ? 'Yenileniyor...' : '↻ Yenile'}
          </button>

          <button
            type="button"
            onClick={handleSeedProducts}
            disabled={seeding}
            className="cursor-pointer rounded-lg border border-brand-navy bg-brand-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-navy/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {seeding ? 'Ekleniyor...' : '⚡ Kataloğu Büyüt (+20 Örnek Ürün)'}
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="cursor-pointer rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
          >
            + Yeni Ürün Ekle
          </button>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`mb-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            banner.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Bildirimi kapat"
            className="cursor-pointer rounded px-2 py-0.5 text-xs font-bold hover:bg-black/5"
          >
            ✕
          </button>
        </div>
      )}

      <section
        aria-label="Özet İstatistikler"
        className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <KpiCard
          label="Toplam Ürün"
          value={kpis.totalProducts}
          subtitle="Supabase products tablosu"
          accentClass="bg-brand-navy"
        />
        <KpiCard
          label="Toplam Sipariş"
          value={kpis.totalOrders}
          subtitle="Tüm sipariş kayıtları"
          accentClass="bg-blue-500"
        />
        <KpiCard
          label="Toplam Ciro ($)"
          value={formatCurrency(kpis.totalRevenue)}
          subtitle="İptal edilen siparişler hariç"
          accentClass="bg-emerald-500"
        />
        <KpiCard
          label="Kritik Stok (< 5 adet)"
          value={kpis.criticalStockCount}
          subtitle={
            onlyLowStock
              ? 'Kritik stok filtresi aktif (kapatmak için tıkla)'
              : 'Filtrelemek için tıklayın'
          }
          accentClass={
            kpis.criticalStockCount > 0 ? 'bg-red-500' : 'bg-emerald-500'
          }
          active={onlyLowStock}
          onClick={() => {
            setActiveTab('products')
            setOnlyLowStock((prev) => !prev)
          }}
        />
      </section>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'products'
                ? 'bg-brand-navy text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            Ürün Yönetimi ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'orders'
                ? 'bg-brand-navy text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            Sipariş Yönetimi ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'questions'
                ? 'bg-brand-navy text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <span>Sorular ({questions.length})</span>
            {unansweredQuestionsCount > 0 && (
              <span className="rounded-full bg-brand-orange px-2 py-0.5 text-[11px] font-bold text-white">
                {unansweredQuestionsCount} yeni
              </span>
            )}
          </button>
        </div>

        <Link
          to="/"
          className="text-sm font-medium text-brand-orange hover:underline"
        >
          Mağaza Vitrinini Gör →
        </Link>
      </div>

      {activeTab === 'products' && (
        <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Ürün adı, marka, kategori veya ID ara..."
                className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm focus:border-brand-orange focus:outline-none sm:max-w-xs"
              />

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-orange focus:outline-none"
              >
                <option value="">Tüm Kategoriler</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700">
                <input
                  type="checkbox"
                  checked={onlyLowStock}
                  onChange={(e) => setOnlyLowStock(e.target.checked)}
                  className="h-4 w-4 accent-[#ff7a00]"
                />
                Kritik Stok (&lt; 5)
              </label>
            </div>

            <span className="text-xs font-medium text-gray-500">
              {filteredProducts.length} ürün gösteriliyor
            </span>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-gray-500">
              Filtrelerle eşleşen ürün bulunamadı.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/80 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    <th className="px-4 py-3">Ürün</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Fiyat</th>
                    <th className="px-4 py-3">Stok</th>
                    <th className="px-4 py-3">Puan</th>
                    <th className="px-4 py-3 text-right">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredProducts.map((product) => {
                    const stock = Number(product.stock ?? 0)
                    const isOut = stock <= 0
                    const isLow = stock > 0 && stock < 5

                    return (
                      <tr
                        key={product.id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={product.thumbnail}
                              alt={product.title}
                              className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 bg-white object-contain p-1"
                            />
                            <div className="min-w-0">
                              <p className="max-w-[260px] truncate font-semibold text-gray-900">
                                {product.title}
                              </p>
                              <p className="text-xs text-gray-500">
                                #{product.id}
                                {product.brand ? ` • ${product.brand}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                            {product.category || '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-brand-navy">
                          ${Number(product.price ?? 0).toFixed(2)}
                          {product.discountPercentage > 0 && (
                            <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-bold text-red-600">
                              -%{Math.round(product.discountPercentage)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                              isOut
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : isLow
                                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isOut
                              ? 'Tükendi (0)'
                              : isLow
                                ? `Kritik (${stock})`
                                : `${stock} adet`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-amber-600">
                          ★ {Number(product.rating ?? 0).toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition hover:border-brand-navy/40 hover:bg-slate-50"
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'orders' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Sipariş no, müşteri adı veya e-posta ara..."
                className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm focus:border-brand-orange focus:outline-none sm:max-w-xs"
              />

              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-orange focus:outline-none"
              >
                <option value="">Tüm Durumlar</option>
                {ORDER_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
                <option value="Kısmen İptal Edildi">Kısmen İptal Edildi</option>
              </select>
            </div>

            <span className="text-xs font-medium text-gray-500">
              {filteredOrders.length} sipariş listeleniyor
            </span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center text-sm text-gray-500 shadow-sm">
              Kriterlere uygun sipariş bulunamadı.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const badgeClass =
                  ORDER_BADGE_CLASSES[order.status] ||
                  ORDER_BADGE_CLASSES['Hazırlanıyor']
                const isUpdating = updatingOrderId === order.id

                return (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 bg-gray-50/75 px-5 py-4">
                      <div className="flex flex-wrap items-center gap-5 text-sm">
                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Sipariş No
                          </span>
                          <span className="font-mono font-bold text-brand-navy">
                            #{order.id}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Müşteri
                          </span>
                          <span className="font-semibold text-gray-900">
                            {order.customerName}
                          </span>
                          {order.userEmail && (
                            <span className="block text-xs text-gray-500">
                              {order.userEmail}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Tarih
                          </span>
                          <span className="text-gray-700">
                            {formatDate(order.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {(() => {
                          const isRefundedOrCancelled =
                            order.status === 'İptal Edildi' ||
                            order.paymentStatus === 'refunded'
                          const isCod = order.paymentMethod === 'cash_on_delivery'
                          const paymentLabel = isRefundedOrCancelled
                            ? 'İptal / İade Edildi'
                            : isCod
                              ? 'Kapıda Ödeme • Ödeme Bekleniyor'
                              : 'Kart (Demo) • Ödendi'
                          const paymentClass = isRefundedOrCancelled
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : isCod
                              ? 'border-orange-200 bg-orange-50 text-orange-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          return (
                            <span
                              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${paymentClass}`}
                            >
                              {paymentLabel}
                            </span>
                          )
                        })()}

                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${badgeClass}`}
                        >
                          {order.status}
                        </span>

                        <div className="text-right">
                          <span className="block text-base font-extrabold text-brand-navy">
                            {formatCurrency(order.totalAmount)}
                          </span>
                          <span className="text-[11px] text-gray-500">
                            {order.itemCount} adet ürün
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`status-${order.id}`}
                            className="sr-only"
                          >
                            Sipariş durumu seç
                          </label>
                          <select
                            id={`status-${order.id}`}
                            value={
                              ORDER_STATUS_OPTIONS.includes(order.status) ||
                              order.status === 'Kısmen İptal Edildi'
                                ? order.status
                                : 'Hazırlanıyor'
                            }
                            disabled={isUpdating}
                            onChange={(e) =>
                              handleOrderStatusChange(order.id, e.target.value)
                            }
                            className="cursor-pointer rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy focus:border-brand-orange focus:outline-none disabled:opacity-60"
                          >
                            {order.status === 'Kısmen İptal Edildi' && (
                              <option value="Kısmen İptal Edildi" disabled>
                                Kısmen İptal Edildi
                              </option>
                            )}
                            {ORDER_STATUS_OPTIONS.map((statusOption) => (
                              <option key={statusOption} value={statusOption}>
                                {statusOption}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 border-b border-gray-100 bg-slate-50/60 px-5 py-3 text-xs text-gray-600 sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-gray-700">
                          Telefon:{' '}
                        </span>
                        <span
                          className={
                            order.phone ? 'text-gray-900' : 'italic text-gray-400'
                          }
                        >
                          {order.phone || 'Belirtilmemiş'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">
                          Teslimat Adresi:{' '}
                        </span>
                        <span
                          className={
                            order.shipping_address
                              ? 'text-gray-900'
                              : 'italic text-gray-400'
                          }
                        >
                          {order.shipping_address || 'Belirtilmemiş'}
                        </span>
                      </div>
                    </div>

                    {order.items.length > 0 && (
                      <div className="divide-y divide-gray-100 px-5 py-2">
                        {order.items.map((item, idx) => (
                          <div
                            key={`${order.id}-${item.id}-${item.variant || 'default'}-${idx}`}
                            className={`flex items-center justify-between gap-3 py-2 text-xs ${
                              item.isCancelled ? 'opacity-50 line-through' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2.5">
                              {item.thumbnail && (
                                <img
                                  src={item.thumbnail}
                                  alt={item.title}
                                  className="h-9 w-9 rounded border border-gray-100 object-contain p-0.5"
                                />
                              )}
                              <span className="font-medium text-gray-800">
                                {item.title}
                              </span>
                              {item.variant && (
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-brand-navy">
                                  {item.variantLabel
                                    ? `${item.variantLabel}: `
                                    : ''}
                                  {item.variant}
                                </span>
                              )}
                              <span className="text-gray-400">
                                × {item.quantity}
                              </span>
                            </div>
                            <span className="font-semibold text-gray-700">
                              ${(Number(item.price) * Number(item.quantity)).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'questions' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <input
                type="search"
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
                placeholder="Ürün adı, müşteri adı veya soru ara..."
                className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm focus:border-brand-orange focus:outline-none sm:max-w-xs"
              />

              <select
                value={questionStatusFilter}
                onChange={(e) => setQuestionStatusFilter(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-brand-orange focus:outline-none"
              >
                <option value="all">Tüm Sorular</option>
                <option value="pending">Yanıt Bekleyenler</option>
                <option value="answered">Yanıtlananlar</option>
              </select>
            </div>

            <span className="text-xs font-medium text-gray-500">
              {filteredQuestions.length} soru listeleniyor
            </span>
          </div>

          {questionsError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {questionsError}
            </div>
          )}

          {filteredQuestions.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center text-sm text-gray-500 shadow-sm">
              Kriterlere uygun ürün sorusu bulunamadı.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((item) => {
                const isAnswered = Boolean(item.answer?.trim())
                const draftValue =
                  answerDrafts[item.id] !== undefined
                    ? answerDrafts[item.id]
                    : item.answer || ''
                const isSaving = savingQuestionId === item.id

                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/75 px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-4 text-sm">
                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Ürün
                          </span>
                          <Link
                            to={`/product/${item.productId}`}
                            className="font-semibold text-brand-navy hover:text-brand-orange hover:underline"
                          >
                            {item.productTitle || `Ürün #${item.productId}`}
                          </Link>
                        </div>

                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Müşteri
                          </span>
                          <span className="font-semibold text-gray-900">
                            {item.customerName}
                          </span>
                          {item.customerEmail && (
                            <span className="block text-xs text-gray-500">
                              {item.customerEmail}
                            </span>
                          )}
                        </div>

                        <div>
                          <span className="block text-[11px] font-medium uppercase text-gray-400">
                            Tarih
                          </span>
                          <span className="text-gray-700">
                            {formatDate(item.createdAt)}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                          isAnswered
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {isAnswered ? 'Yanıtlandı' : 'Yanıt Bekleniyor'}
                      </span>
                    </div>

                    <div className="space-y-4 p-5">
                      <div className="rounded-xl border border-gray-100 bg-slate-50/70 p-3.5">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-gray-400">
                          Müşteri Sorusu
                        </span>
                        <p className="mt-1 text-sm font-medium text-gray-900">
                          {item.question}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`answer-${item.id}`}
                            className="text-xs font-semibold text-gray-700"
                          >
                            Satıcı Yanıtı
                          </label>
                          {item.answeredBy && (
                            <span className="text-[11px] text-gray-500">
                              Yanıtlayan: <strong>{item.answeredBy}</strong>
                            </span>
                          )}
                        </div>

                        <textarea
                          id={`answer-${item.id}`}
                          rows={2}
                          maxLength={2000}
                          value={draftValue}
                          onChange={(e) =>
                            setAnswerDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Müşterinin sorusuna net ve yardımcı bir yanıt yazın..."
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                        />

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleAnswerSubmit(item)}
                            className="cursor-pointer rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-navy/90 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                          >
                            {isSaving
                              ? 'Kaydediliyor...'
                              : isAnswered
                                ? 'Yanıtı Güncelle'
                                : 'Cevabı Kaydet'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingProduct ? 'Ürünü Düzenle' : 'Yeni Ürün Ekle'}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="text-xl font-bold text-brand-navy">
                {editingProduct
                  ? `Ürünü Düzenle (#${editingProduct.id})`
                  : 'Yeni Ürün Ekle'}
              </h2>
              <button
                type="button"
                onClick={closeProductModal}
                aria-label="Kapat"
                className="cursor-pointer rounded-lg px-2.5 py-1 text-gray-500 transition hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            {formError && (
              <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {formError}
              </p>
            )}

            <form onSubmit={handleProductSubmit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Ürün Adı *
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={formValues.title}
                    onChange={handleFieldChange}
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="Örn: Kablosuz Mekanik Klavye"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Marka
                  </label>
                  <input
                    type="text"
                    name="brand"
                    maxLength={80}
                    value={formValues.brand}
                    onChange={handleFieldChange}
                    placeholder="Örn: Apple, Samsung, Nike"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Kategori *
                  </label>
                  <input
                    type="text"
                    name="category"
                    list="admin-category-options"
                    maxLength={60}
                    value={formValues.category}
                    onChange={handleFieldChange}
                    required
                    placeholder="Örn: smartphones, laptops"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                  <datalist id="admin-category-options">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Fiyat ($) *
                  </label>
                  <input
                    type="number"
                    name="price"
                    step="0.01"
                    min="0.01"
                    max="1000000"
                    value={formValues.price}
                    onChange={handleFieldChange}
                    required
                    placeholder="99.90"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    İndirim Oranı (%)
                  </label>
                  <input
                    type="number"
                    name="discountPercentage"
                    step="0.01"
                    min="0"
                    max="99"
                    value={formValues.discountPercentage}
                    onChange={handleFieldChange}
                    placeholder="0"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Stok Adedi *
                  </label>
                  <input
                    type="number"
                    name="stock"
                    min="0"
                    max="1000000"
                    step="1"
                    value={formValues.stock}
                    onChange={handleFieldChange}
                    required
                    placeholder="25"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">
                    Puan (0 - 5)
                  </label>
                  <input
                    type="number"
                    name="rating"
                    min="0"
                    max="5"
                    step="0.01"
                    value={formValues.rating}
                    onChange={handleFieldChange}
                    placeholder="4.5"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-slate-50/75 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-gray-800">
                    Ürün Görseli (Dosya Yükle veya Harici URL) *
                  </label>
                  <label
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-navy/90 ${
                      uploadingImage ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      onChange={handleImageFileSelect}
                      disabled={uploadingImage}
                      className="sr-only"
                    />
                    {uploadingImage
                      ? 'Supabase Storage’a Yükleniyor...'
                      : '📁 Bilgisayardan Görsel Seç'}
                  </label>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="url"
                    name="thumbnail"
                    value={formValues.thumbnail}
                    onChange={handleFieldChange}
                    required
                    placeholder="https://... (otomatik dolar veya harici URL yapıştırın)"
                    className="w-full flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                  {formValues.thumbnail && (
                    <img
                      src={formValues.thumbnail}
                      alt="Önizleme"
                      className="h-14 w-14 shrink-0 rounded-lg border border-gray-200 bg-white object-contain p-1"
                    />
                  )}
                </div>

                <p className="mt-1.5 text-[11px] text-gray-500">
                  Seçilen dosyalar Supabase Storage <code className="font-mono">product-images</code> bucket’ına yüklenir ve public URL otomatik atanır.
                </p>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Ek Galeri Görselleri (Opsiyonel, yalnızca https:// URL’leri virgülle ayırın)
                  </label>
                  <input
                    type="text"
                    name="extraImages"
                    value={formValues.extraImages}
                    onChange={handleFieldChange}
                    placeholder="https://ornek.com/gorsel-2.jpg, https://ornek.com/gorsel-3.jpg"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs focus:border-brand-orange focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700">
                  Açıklama
                </label>
                <textarea
                  name="description"
                  rows={3}
                  maxLength={2000}
                  value={formValues.description}
                  onChange={handleFieldChange}
                  placeholder="Ürün özelliklerini ve teknik detaylarını yazın..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={closeProductModal}
                  disabled={savingProduct || uploadingImage}
                  className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || uploadingImage}
                  className="cursor-pointer rounded-lg bg-brand-orange px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingProduct
                    ? 'Kaydediliyor...'
                    : editingProduct
                      ? 'Değişiklikleri Kaydet'
                      : 'Ürünü Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ürün Silme Onayı"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-gray-900">
              Ürünü silmek istediğinize emin misiniz?
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              <strong className="text-brand-navy">{deleteTarget.title}</strong>{' '}
              (#{deleteTarget.id}) veritabanından kalıcı olarak silinecektir. Bu işlem geri alınamaz.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingProduct}
                className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingProduct}
                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {deletingProduct ? 'Siliniyor...' : 'Evet, Ürünü Sil'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

function Admin() {
  const { user, authReady } = useAuth()

  if (!authReady) {
    return <Loader text="Yönetici yetkisi kontrol ediliyor..." />
  }

  if (!isAdminUser(user)) {
    return <Navigate to="/" replace />
  }

  return <AdminDashboard user={user} />
}

export default Admin
