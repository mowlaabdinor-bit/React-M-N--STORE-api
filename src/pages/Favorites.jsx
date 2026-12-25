import { Link } from 'react-router-dom'
import ProductList from '../components/ProductList'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { useFavorites } from '../context/FavoritesContext'

function Favorites() {
  const { user, openAuthModal } = useAuth()
  const { items, count } = useFavorites()
  const { addToCart, showToast } = useCart()

  const handleAddAllToCart = () => {
    if (!items || items.length === 0) return
    if (!user) {
      showToast('Sepete eklemek için lütfen giriş yapın.')
      openAuthModal('login')
      return
    }
    let addedCount = 0
    let skippedCount = 0
    items.forEach((item) => {
      const ok = addToCart(item, 1)
      if (ok) addedCount += 1
      else skippedCount += 1
    })
    if (skippedCount > 0) {
      showToast(`${addedCount} ürün eklendi, ${skippedCount} ürün stok nedeniyle atlandı`)
    } else {
      showToast('Tüm favoriler sepete eklendi ✓')
    }
  }

  if (count === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <div className="mb-4 text-5xl text-red-400">♡</div>
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Henüz favorin yok
        </h1>
        <p className="mb-6 text-gray-500">
          Beğendiğin ürünlerdeki kalbe dokunarak buraya ekleyebilirsin.
        </p>
        <Link
          to="/"
          className="inline-block rounded-lg bg-brand-orange px-6 py-3 font-semibold text-white transition hover:brightness-110"
        >
          Ürünlere göz at
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-orange hover:underline"
      >
        ← Alışverişe Devam Et
      </Link>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-gray-900">
          Favorilerim <span className="text-lg text-gray-400">({count})</span>
        </h1>

        <button
          type="button"
          onClick={handleAddAllToCart}
          className="rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 active:scale-[0.98]"
        >
          Tümünü Sepete Aktar
        </button>
      </div>

      <ProductList products={items} />
    </main>
  )
}

export default Favorites
