import { memo } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { getDiscountInfo } from '../utils/pricing'
import FavoriteButton from './FavoriteButton'

function ProductCard({ product }) {
  const {
    id,
    title,
    brand,
    thumbnail,
    price,
    discountPercentage,
    rating,
    category,
    stock,
  } = product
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
    <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
      <Link to={`/product/${id}`} className="flex flex-1 flex-col">
        <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gray-50 p-2 sm:h-48 sm:p-3">
          {hasDiscount && (
            <span className="absolute left-2 top-2 z-10 rounded-md bg-red-500 px-1.5 py-0.5 text-[11px] font-bold text-white shadow-sm sm:px-2 sm:text-xs">
              -%{discountRate}
            </span>
          )}
          <img
            src={thumbnail}
            alt={title}
            loading="lazy"
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
          />
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-2.5 pb-2 sm:gap-2 sm:p-4 sm:pb-2.5">
          <span className="truncate text-[11px] font-medium uppercase tracking-wide text-brand-orange sm:text-xs">
            {category}
          </span>

          {(brand || typeof rating === 'number') && (
            <div className="flex min-h-4 items-center justify-between gap-1.5 text-[11px] sm:text-xs">
              {brand && (
                <span className="truncate font-medium text-gray-400">
                  {brand}
                </span>
              )}
              {typeof rating === 'number' && (
                <span className="ml-auto shrink-0 font-semibold text-amber-500">
                  ★ {rating.toFixed(1)}
                </span>
              )}
            </div>
          )}

          <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-gray-800 sm:text-sm md:text-base">
            {title}
          </h3>

          <div className="mt-auto flex flex-wrap items-baseline gap-1.5 pt-1.5 sm:pt-2">
            <span className="text-base font-bold text-brand-navy sm:text-lg">
              ${Number(price ?? 0).toFixed(2)}
            </span>
            {hasDiscount && originalPrice !== null && (
              <span className="text-[11px] text-gray-400 line-through sm:text-xs">
                ${Number(originalPrice).toFixed(2)}
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className="mt-auto p-2.5 pt-0 sm:p-4 sm:pt-0">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock || reachedLimit}
          aria-label={`${title} ürününü sepete ekle`}
          className="w-full truncate rounded-lg bg-brand-orange px-2 py-2 text-xs font-semibold text-white transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 sm:px-3 sm:text-sm"
        >
          {isOutOfStock
            ? 'Tükendi'
            : reachedLimit
              ? 'Maksimum stok sınırında'
              : 'Sepete Ekle'}
        </button>
      </div>

      <FavoriteButton product={product} className="absolute right-2 top-2 z-10" />
    </div>
  )
}

export default memo(ProductCard)
