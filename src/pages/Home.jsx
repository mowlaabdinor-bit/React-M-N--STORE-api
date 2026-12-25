import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  getCategoryList,
  getProducts,
  getProductsByCategory,
  searchProducts,
} from '../api/productService'
import { isAbortLikeError } from '../api/questionService'
import Loader from '../components/Loader'
import ProductList from '../components/ProductList'
import SortSelect, { SORT_OPTIONS } from '../components/SortSelect'

const COMPARATORS = {
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'rating-desc': (a, b) => b.rating - a.rating,
}

const VALID_SORTS = SORT_OPTIONS.map((o) => o.value)

const categoryButtonBase =
  'shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition cursor-pointer'
const categoryButtonActive = 'bg-brand-orange text-white shadow-sm'
const categoryButtonPassive =
  'border border-gray-200 bg-white text-gray-700 hover:border-brand-orange/50 hover:bg-brand-orange/5 hover:text-brand-navy'

function Home() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedCategory = searchParams.get('category') ?? ''
  const searchTerm = searchParams.get('q') ?? ''
  const trimmedQuery = searchTerm.trim()

  const rawSort = searchParams.get('sort') ?? ''
  const sort = VALID_SORTS.includes(rawSort) ? rawSort : ''

  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [totalCount, setTotalCount] = useState(null)
  const [debouncedQuery, setDebouncedQuery] = useState(trimmedQuery)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    getCategoryList({ signal: controller.signal })
      .then(setCategories)
      .catch((err) => {
        if (!isAbortLikeError(err, controller.signal)) {
          console.error('Kategoriler yüklenemedi:', err)
        }
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const delay = trimmedQuery ? 300 : 0
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmedQuery)
    }, delay)
    return () => clearTimeout(timer)
  }, [trimmedQuery])

  useEffect(() => {
    const controller = new AbortController()

    async function loadProducts() {
      try {
        setLoading(true)
        setError(null)

        let data
        if (debouncedQuery) {
          data = await searchProducts(debouncedQuery, {
            signal: controller.signal,
          })
        } else if (selectedCategory) {
          data = await getProductsByCategory(selectedCategory, {
            signal: controller.signal,
          })
        } else {
          data = await getProducts({ limit: 1000, signal: controller.signal })
        }

        const isCombinedFilter = Boolean(debouncedQuery && selectedCategory)
        const list = isCombinedFilter
          ? data.products.filter((p) => p.category === selectedCategory)
          : data.products

        setProducts(list)
        setTotalCount(
          isCombinedFilter
            ? list.length
            : typeof data.total === 'number'
              ? data.total
              : list.length,
        )
      } catch (err) {
        if (!isAbortLikeError(err, controller.signal)) {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadProducts()
    return () => controller.abort()
  }, [selectedCategory, debouncedQuery])

  const isLoading = loading || trimmedQuery !== debouncedQuery

  const visibleProducts = useMemo(() => {
    const compare = COMPARATORS[sort]
    if (!compare) return products
    return [...products].sort(compare)
  }, [products, sort])

  const updateParam = (key, value) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const clearCategory = () => updateParam('category', '')

  const resetFilters = () => {
    setSearchParams({}, { replace: true })
  }

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-brand-navy sm:text-3xl">
          Ürünler
        </h1>

        {selectedCategory && (
          <button
            type="button"
            onClick={clearCategory}
            aria-label="Kategori filtresini kaldır"
            className="inline-flex items-center gap-2 rounded-full bg-brand-orange/10 px-3 py-1 text-sm font-medium capitalize text-brand-orange transition hover:bg-brand-orange/20"
          >
            {selectedCategory.replace(/-/g, ' ')}
            <span aria-hidden="true">✕</span>
          </button>
        )}
      </div>

      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav
          aria-label="Ürün kategorileri"
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1"
        >
          <button
            type="button"
            onClick={() => updateParam('category', '')}
            aria-pressed={selectedCategory === ''}
            className={`${categoryButtonBase} ${
              selectedCategory === ''
                ? categoryButtonActive
                : categoryButtonPassive
            }`}
          >
            Tümü
          </button>

          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => updateParam('category', cat.slug)}
              aria-pressed={selectedCategory === cat.slug}
              className={`${categoryButtonBase} ${
                selectedCategory === cat.slug
                  ? categoryButtonActive
                  : categoryButtonPassive
              }`}
            >
              {cat.name}
            </button>
          ))}
        </nav>

        <div className="w-full shrink-0 md:w-64">
          <SortSelect
            value={sort}
            onChange={(value) => updateParam('sort', value)}
          />
        </div>
      </div>

      {isLoading && <Loader text={trimmedQuery ? 'Aranıyor...' : 'Yükleniyor...'} />}

      {error && (
        <p className="rounded-lg bg-red-50 p-4 text-red-600">
          Bir hata oluştu: {error}
        </p>
      )}

      {!isLoading && !error && (
        visibleProducts.length === 0 ? (
          <div className="my-8 flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange/10 text-2xl">
              🔍
            </div>
            <h2 className="mb-2 text-xl font-bold text-brand-navy">
              Aradığınız kriterlere uygun ürün bulunamadı
            </h2>
            <p className="mb-6 max-w-md text-sm text-gray-500">
              Farklı bir arama kelimesi deneyebilir veya mevcut filtreleri temizleyerek tüm ürünleri yeniden görüntüleyebilirsiniz.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98]"
            >
              Aramayı Temizle / Tüm Ürünleri Gör
            </button>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-gray-500">
              {totalCount ?? visibleProducts.length} ürün listeleniyor
            </p>
            <ProductList
              products={visibleProducts}
              gridClassName="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5"
            />
          </>
        )
      )}
    </main>
  )
}

export default Home