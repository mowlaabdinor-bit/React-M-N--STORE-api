import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import {
  FREE_SHIPPING_UNDER_LIMIT,
  STANDARD_SHIPPING_FEE,
  calculateShippingCost,
} from '../utils/pricing'
import { getCategoryVariantConfig } from '../utils/variants'

function Cart() {
  const {
    items,
    totalItems,
    totalPrice,
    increaseQuantity,
    decreaseQuantity,
    updateItemVariant,
    removeFromCart,
    clearCart,
    getQuantity,
  } = useCart()

  const subtotal = totalPrice
  const shippingCost = calculateShippingCost(subtotal)
  const hasFreeShipping = shippingCost === 0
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
          onClick={() => {
            if (window.confirm('Sepetteki tüm ürünleri temizlemek istediğinize emin misiniz?')) {
              clearCart()
            }
          }}
          className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:text-sm"
        >
          Sepeti Temizle
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ul className="space-y-4 lg:col-span-2">
          {items.map((item) => {
            const itemKey = item.cartKey || item.id
            const variantConfig = getCategoryVariantConfig(
              item.category,
              item.title,
            )
            const matchedOpt = variantConfig.options.find(
              (opt) => opt.value === item.variant,
            )
            const itemMultiplier =
              Number(item.multiplier) > 0
                ? Number(item.multiplier)
                : Number(matchedOpt?.multiplier) > 0
                  ? Number(matchedOpt.multiplier)
                  : 1
            const stockUnit = item.stockUnit || variantConfig.stockUnit || 'adet'
            const usedForProduct = getQuantity(item.id)
            const reachedStockLimit = usedForProduct + itemMultiplier > item.stock

            return (
              <li
                key={itemKey}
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
                      onClick={() => removeFromCart(itemKey)}
                      aria-label={`${item.title} ürününü sepetten çıkar`}
                      className="cursor-pointer text-gray-400 hover:text-red-600"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-gray-500">
                    <span>Birim fiyat: ${item.price.toFixed(2)}</span>

                    {variantConfig.type !== 'unit' ? (
                      <label className="inline-flex items-center gap-1.5 font-medium text-gray-700">
                        <span>{variantConfig.label}:</span>
                        <select
                          aria-label={`${item.title} ${variantConfig.label} seçimi`}
                          value={item.variant || variantConfig.defaultValue}
                          onChange={(e) =>
                            updateItemVariant(itemKey, e.target.value)
                          }
                          className="cursor-pointer rounded-md border border-gray-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-brand-navy focus:border-brand-orange focus:outline-none"
                        >
                          {variantConfig.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      item.variant && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-gray-700">
                          {item.variantLabel || 'Birim'}: {item.variant}
                        </span>
                      )
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center rounded-lg border border-gray-300">
                      <button
                        type="button"
                        onClick={() => decreaseQuantity(itemKey)}
                        aria-label="Adedi azalt"
                        className="cursor-pointer px-3 py-1 text-lg text-gray-700 hover:bg-gray-100"
                      >
                        −
                      </button>
                      <span className="min-w-8 text-center text-sm font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => increaseQuantity(itemKey)}
                        disabled={reachedStockLimit}
                        aria-label="Adedi artır"
                        className="cursor-pointer px-3 py-1 text-lg text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
                      >
                        +
                      </button>
                    </div>

                    <span className="text-lg font-bold text-gray-900">
                      ${(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>

                  {reachedStockLimit && (
                    <p className="text-xs text-amber-600">
                      Stok sınırına ulaştın ({item.stock} {stockUnit})
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <aside className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="mb-4 text-lg font-bold text-gray-900">
            Sipariş Özeti
          </h2>

          <div
            className={`mb-5 rounded-xl border p-3.5 ${
              hasFreeShipping
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <p
              className={`text-xs font-semibold sm:text-sm ${
                hasFreeShipping ? 'text-emerald-700' : 'text-brand-navy'
              }`}
            >
              {hasFreeShipping
                ? `✓ $${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} altı siparişlerde kargo ücretsiz!`
                : `$${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} ve üzeri siparişlerde sabit kargo uygulanır`}
            </p>
            <p className="mt-1 text-[11px] text-gray-500">
              {hasFreeShipping
                ? `Sepet tutarınız $${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} altında olduğu için kargo ücreti $0.00 olarak hesaplandı.`
                : `$${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} altındaki siparişler ücretsiz, $${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} ve üzeri siparişler $${STANDARD_SHIPPING_FEE.toFixed(2)} sabit kargo ücretlidir.`}
            </p>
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
                {hasFreeShipping ? 'Ücretsiz ($0.00)' : `$${shippingCost.toFixed(2)}`}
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
