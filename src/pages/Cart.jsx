import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'

const FREE_SHIPPING_THRESHOLD = 50
const FREE_SHIPPING_ITEM_COUNT = 15
const STANDARD_SHIPPING_FEE = 4.99

function Cart() {
  const {
    items,
    totalItems,
    totalPrice,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    clearCart,
  } = useCart()

  const subtotal = totalPrice
  const hasFreeShipping =
    subtotal >= FREE_SHIPPING_THRESHOLD ||
    totalItems >= FREE_SHIPPING_ITEM_COUNT
  const remainingForFreeShipping = Math.max(
    0,
    FREE_SHIPPING_THRESHOLD - subtotal,
  )
  const shippingProgress = hasFreeShipping
    ? 100
    : Math.min(100, Math.max(0, (subtotal / FREE_SHIPPING_THRESHOLD) * 100))
  const shippingCost = hasFreeShipping ? 0 : STANDARD_SHIPPING_FEE
  const grandTotal = subtotal + shippingCost

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <div className="mb-4 text-5xl">🛒</div>
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Sepetin boş
        </h1>
        <p className="mb-6 text-gray-500">
          Henüz sepetine ürün eklemedin.
        </p>
        <Link
          to="/"
          className="inline-block rounded-lg bg-brand-orange px-6 py-3 font-semibold text-white transition hover:brightness-110"
        >
          Alışverişe başla
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-orange hover:underline"
      >
        ← Alışverişe Devam Et
      </Link>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-gray-900">Sepetim</h1>
        <button
          type="button"
          onClick={clearCart}
          className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:text-sm"
        >
          Sepeti Temizle
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Ürün listesi */}
        <ul className="space-y-4 lg:col-span-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <Link
                to={`/product/${item.id}`}
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-gray-50"
              >
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="h-full w-full object-contain"
                />
              </Link>

              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/product/${item.id}`}
                    className="font-semibold text-gray-800 hover:text-brand-orange"
                  >
                    {item.title}
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    aria-label={`${item.title} ürününü sepetten çıkar`}
                    className="text-gray-400 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>

                <p className="text-sm text-gray-500">
                  Birim fiyat: ${item.price.toFixed(2)}
                </p>

                <div className="mt-auto flex items-center justify-between">
                  <div className="flex items-center rounded-lg border border-gray-300">
                    <button
                      type="button"
                      onClick={() => decreaseQuantity(item.id)}
                      aria-label="Adedi azalt"
                      className="px-3 py-1 text-lg text-gray-700 hover:bg-gray-100"
                    >
                      −
                    </button>
                    <span className="min-w-8 text-center text-sm font-medium">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => increaseQuantity(item.id)}
                      disabled={item.quantity >= item.stock}
                      aria-label="Adedi artır"
                      className="px-3 py-1 text-lg text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                    >
                      +
                    </button>
                  </div>

                  <span className="text-lg font-bold text-gray-900">
                    ${(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>

                {item.quantity >= item.stock && (
                  <p className="text-xs text-amber-600">
                    Stok sınırına ulaştın ({item.stock} adet)
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* Özet */}
        <aside className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="mb-4 text-lg font-bold text-gray-900">
            Sipariş Özeti
          </h2>

          {/* Ücretsiz Kargo Eşiği ve İlerleme Göstergesi */}
          <div
            className={`mb-5 rounded-xl border p-3.5 ${
              hasFreeShipping
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-brand-orange/25 bg-brand-orange/5'
            }`}
          >
            <p
              className={`text-xs font-semibold sm:text-sm ${
                hasFreeShipping ? 'text-emerald-700' : 'text-brand-navy'
              }`}
            >
              {hasFreeShipping ? (
                '✓ Ücretsiz kargo hakkı kazandınız!'
              ) : (
                <>
                  Ücretsiz kargoya kalan tutar:{' '}
                  <span className="text-brand-orange">
                    ${remainingForFreeShipping.toFixed(2)}
                  </span>
                </>
              )}
            </p>
            {!hasFreeShipping && (
              <p className="mt-1 text-[11px] text-gray-500">
                ${FREE_SHIPPING_THRESHOLD.toFixed(2)} ve üzeri ya da{' '}
                {FREE_SHIPPING_ITEM_COUNT}+ ürün siparişlerinde kargo ücretsizdir.
              </p>
            )}

            <div
              role="progressbar"
              aria-label="Ücretsiz kargo ilerleme durumu"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(shippingProgress)}
              className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-gray-200"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  hasFreeShipping ? 'bg-emerald-500' : 'bg-brand-orange'
                }`}
                style={{ width: `${shippingProgress}%` }}
              />
            </div>
          </div>

          <dl className="space-y-2.5 text-sm text-gray-600">
            <div className="flex items-center justify-between">
              <dt>Ürün adedi</dt>
              <dd className="font-medium text-gray-900">{totalItems} adet</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt>Ara Toplam</dt>
              <dd className="font-medium text-gray-900">
                ${subtotal.toFixed(2)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt>Kargo</dt>
              <dd
                className={
                  hasFreeShipping
                    ? 'font-semibold text-emerald-600'
                    : 'font-medium text-gray-900'
                }
              >
                {hasFreeShipping ? 'Ücretsiz' : `$${shippingCost.toFixed(2)}`}
              </dd>
            </div>
          </dl>

          <div className="my-4 border-t border-gray-200" />

          <div className="flex items-baseline justify-between">
            <span className="text-base font-bold text-gray-900">
              Genel Toplam
            </span>
            <span className="text-xl font-bold text-brand-navy">
              ${grandTotal.toFixed(2)}
            </span>
          </div>

          {/* Ödemeye Geç Butonu */}
          <Link
            to="/checkout"
            className="mt-6 block w-full rounded-lg bg-brand-orange px-6 py-3.5 text-center text-base font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
          >
            Ödemeye Geç
          </Link>
        </aside>
      </div>
    </main>
  )
}

export default Cart