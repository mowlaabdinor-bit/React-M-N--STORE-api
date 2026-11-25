import { memo } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import FavoriteButton from './FavoriteButton'

function ProductCard({ product }) {
  const { id, title, thumbnail, price, rating, category, stock } = product
  const { addToCart } = useCart()

  const handleAddToCart = (e) => {
    e.preventDefault()
    e.stopPropagation()
    addToCart(product, 1)
  }

  const isOutOfStock = stock === 0

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md">
      <Link to={`/product/${id}`} className="flex flex-1 flex-col">
        <div className="flex h-36 items-center justify-center bg-gray-50 sm:h-48">
          <img
            src={thumbnail}
            alt={title}
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="flex flex-1 flex-col gap-2 p-3 pb-2 sm:p-4 sm:pb-2">
          <span className="text-xs font-medium uppercase tracking-wide text-brand-orange">
            {category}
          </span>
          <h3 className="line-clamp-2 text-sm font-semibold text-gray-800 sm:text-base">
            {title}
          </h3>

          <div className="mt-auto flex items-center justify-between pt-2">
            <span className="text-lg font-bold text-brand-navy">
              ${price.toFixed(2)}
            </span>
            <span className="text-sm text-amber-500">
              ★ {rating.toFixed(1)}
            </span>
          </div>
        </div>
      </Link>

      <div className="p-3 pt-0 sm:p-4 sm:pt-0">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          aria-label={`${title} ürününü sepete ekle`}
          className="w-full rounded-lg bg-brand-orange py-2 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 sm:text-sm"
        >
          {isOutOfStock ? 'Tükendi' : 'Sepete Ekle'}
        </button>
      </div>

      <FavoriteButton product={product} className="absolute right-2 top-2" />
    </div>
  )
}

export default memo(ProductCard)
