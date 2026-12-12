import { memo } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { getDiscountInfo } from '../utils/pricing'
import FavoriteButton from './FavoriteButton'

function ProductCard({ product }) {
  const { id, title, thumbnail, price, discountPercentage, rating, category, stock } = product
  const { addToCart, getQuantity } = useCart()
  const { hasDiscount, discountRate, originalPrice } = getDiscountInfo(
    price,
    discountPercentage,
  )

  const hasStock = typeof stock === 'number'
  const inCart = getQuantity(id)
  const isOutOfStock = hasStock && stock <= 0
  const reachedLimit = hasStock && !isOutOfStock && inCart >= stock

  const handleAddToCart = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (isOutOfStock || reachedLimit) return
    addToCart(product, 1)
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:shadow-md">
      <Link to={`/product/${id}`} className="flex flex-1 flex-col">
        <div className="relative flex h-36 items-center justify-center bg-gray-50 sm:h-48">
          {hasDiscount && (
            <span className="absolute left-2 top-2 rounded-md bg-red-500 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
              -%{discountRate}
            </span>
          )}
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

          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-lg font-bold text-brand-navy">
                ${price.toFixed(2)}
              </span>
              {hasDiscount && (
                <span className="text-xs text-gray-400 line-through">
                  ${originalPrice.toFixed(2)}
                </span>
              )}
            </div>
            <span className="shrink-0 text-sm text-amber-500">
              ★ {rating.toFixed(1)}
            </span>
          </div>
        </div>
      </Link>

      <div className="p-3 pt-0 sm:p-4 sm:pt-0">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock || reachedLimit}
          aria-label={`${title} ürününü sepete ekle`}
          className="w-full rounded-lg bg-brand-orange py-2 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 sm:text-sm"
        >
          {isOutOfStock
            ? 'Tükendi'
            : reachedLimit
              ? 'Maksimum stok sınırında'
              : 'Sepete Ekle'}
        </button>
      </div>

      <FavoriteButton product={product} className="absolute right-2 top-2" />
    </div>
  )
}

export default memo(ProductCard)
