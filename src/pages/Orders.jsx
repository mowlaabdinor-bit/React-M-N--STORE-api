import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { readJSON, writeJSON } from '../utils/storage'

function formatDate(isoString) {
  try {
    const d = new Date(isoString)
    return d.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return isoString
  }
}

function renderStatusBadge(status) {
  switch (status) {
    case 'İptal Edildi':
      return (
        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          İptal Edildi
        </span>
      )
    case 'Kısmen İptal Edildi':
      return (
        <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
          Kısmen İptal Edildi
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center rounded-full border border-amber-200/60 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
          {status || 'Hazırlanıyor'}
        </span>
      )
  }
}

function Orders() {
  const { user } = useAuth()
  const key = user?.id ? `mini-store-orders-${user.id}` : 'mini-store-orders-guest'
  const [, forceUpdate] = useState(0)
  const [expandedOrders, setExpandedOrders] = useState({})

  useEffect(() => {
    function handleStorage(e) {
      if (e.key === key) {
        forceUpdate((n) => n + 1)
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [key])

  const orders = readJSON(key, [])

  const toggleDetails = (orderId) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }))
  }

  const handleCancelItem = (orderId, itemId) => {
    const confirmed = window.confirm(
      'Bu ürünü siparişinizden iptal etmek istediğinize emin misiniz?',
    )
    if (!confirmed) return

    const currentOrders = readJSON(key, [])
    const updated = currentOrders.map((ord) => {
      if (ord.id !== orderId) return ord

      const updatedItems = (ord.items || []).map((item) =>
        item.id === itemId ? { ...item, isCancelled: true } : item,
      )

      const activeItems = updatedItems.filter((i) => !i.isCancelled)
      const cancelledItems = updatedItems.filter((i) => i.isCancelled)

      const newTotal = activeItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      )
      const newItemCount = activeItems.reduce(
        (sum, item) => sum + item.quantity,
        0,
      )

      let newStatus = 'Hazırlanıyor'
      if (activeItems.length === 0) {
        newStatus = 'İptal Edildi'
      } else if (cancelledItems.length > 0) {
        newStatus = 'Kısmen İptal Edildi'
      }

      return {
        ...ord,
        items: updatedItems,
        total: newTotal,
        itemCount: newItemCount,
        status: newStatus,
      }
    })

    writeJSON(key, updated)
    forceUpdate((n) => n + 1)
  }

  const handleCancelEntireOrder = (orderId) => {
    const confirmed = window.confirm(
      'Bu siparişin tamamını iptal etmek istediğinize emin misiniz?',
    )
    if (!confirmed) return

    const currentOrders = readJSON(key, [])
    const updated = currentOrders.map((ord) => {
      if (ord.id !== orderId) return ord
      const updatedItems = (ord.items || []).map((item) => ({
        ...item,
        isCancelled: true,
      }))
      return {
        ...ord,
        items: updatedItems,
        total: 0,
        itemCount: 0,
        status: 'İptal Edildi',
      }
    })

    writeJSON(key, updated)
    forceUpdate((n) => n + 1)
  }

  if (orders.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <div className="mb-4 text-5xl">📦</div>
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Henüz siparişin yok
        </h1>
        <p className="mb-6 text-gray-500">
          {user
            ? 'Geçmiş siparişlerin burada listelenecektir.'
            : 'Oluşturduğun siparişler burada listelenecektir.'}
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

      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">
          Siparişlerim <span className="text-lg font-normal text-gray-400">({orders.length})</span>
        </h1>
      </div>

      <div className="space-y-6">
        {orders.map((order) => {
          const isExpanded = !!expandedOrders[order.id]
          const isCancelable = order.status !== 'İptal Edildi'

          return (
            <article
              key={order.id}
              className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
            >
              {/* Sipariş Üst Bilgi Başlığı */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 bg-gray-50/75 px-5 py-4">
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <div>
                    <span className="block text-xs text-gray-500">Sipariş No</span>
                    <span className="font-mono font-semibold text-brand-navy">
                      #{order.id}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-gray-500">Tarih</span>
                    <span className="text-gray-700">{formatDate(order.date)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {renderStatusBadge(order.status)}

                  <span className="text-base font-bold text-brand-navy">
                    ${order.total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Hızlı Görünüm ve Aksiyon Çubuğu */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 text-sm">
                <div className="flex items-center gap-2 text-gray-600">
                  <span>{order.itemCount} adet aktif ürün</span>
                  {order.paymentMethod && (
                    <>
                      <span>•</span>
                      <span className="text-xs text-gray-500">
                        {order.paymentMethod}
                        {order.cardLastFour ? ` (•••• ${order.cardLastFour})` : ''}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isCancelable && (
                    <button
                      type="button"
                      onClick={() => handleCancelEntireOrder(order.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 hover:border-red-300"
                    >
                      Siparişi İptal Et
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleDetails(order.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    <span>{isExpanded ? 'Detayı Gizle' : 'Detayı Gör'}</span>
                    <span aria-hidden="true">{isExpanded ? '▲' : '▼'}</span>
                  </button>
                </div>
              </div>

              {/* Açılır / Kapanır Detay Bölümü */}
              {isExpanded && (
                <div className="space-y-4 p-5">
                  {/* Ürün Listesi */}
                  <div>
                    <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                      Sipariş Edilen Ürünler
                    </h2>
                    <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100 bg-gray-50/40 p-2">
                      {order.items?.map((item) => {
                        const isItemCancelled = !!item.isCancelled
                        const lineTotal = item.price * item.quantity

                        return (
                          <li
                            key={item.id}
                            className={`flex flex-col gap-3 p-2.5 transition sm:flex-row sm:items-center sm:justify-between ${
                              isItemCancelled
                                ? 'rounded-lg bg-red-50/40 opacity-75'
                                : ''
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <Link
                                to={`/product/${item.id}`}
                                className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-white p-1"
                              >
                                <img
                                  src={item.thumbnail}
                                  alt={item.title}
                                  className="h-full w-full object-contain"
                                />
                              </Link>

                              <div>
                                <Link
                                  to={`/product/${item.id}`}
                                  className={`font-medium ${
                                    isItemCancelled
                                      ? 'text-gray-500 line-through'
                                      : 'text-gray-800 hover:text-brand-orange'
                                  }`}
                                >
                                  {item.title}
                                </Link>
                                <p className="text-xs text-gray-500">
                                  {item.quantity} adet × ${item.price.toFixed(2)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 self-end sm:self-center">
                              <span
                                className={`text-sm font-semibold ${
                                  isItemCancelled
                                    ? 'text-gray-400 line-through'
                                    : 'text-gray-900'
                                }`}
                              >
                                ${lineTotal.toFixed(2)}
                              </span>

                              {isItemCancelled ? (
                                <span className="rounded border border-red-200 bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                                  İptal Edildi
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleCancelItem(order.id, item.id)}
                                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50"
                                >
                                  İptal Et
                                </button>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>

                  {/* Teslimat ve Ödeme Detayları */}
                  <div className="grid gap-3 rounded-lg border border-gray-100 bg-gray-50/75 p-4 text-xs text-gray-600 sm:grid-cols-2">
                    <div>
                      <span className="block font-semibold text-gray-800">
                        Teslimat Adresi
                      </span>
                      <p className="mt-1">
                        {order.customer?.fullName}
                      </p>
                      <p>{order.customer?.address}</p>
                      <p>
                        {order.customer?.city}
                        {order.customer?.postalCode ? ` / ${order.customer.postalCode}` : ''}
                      </p>
                      {order.customer?.phone && (
                        <p className="mt-1 text-gray-500">Tel: {order.customer.phone}</p>
                      )}
                    </div>

                    <div>
                      <span className="block font-semibold text-gray-800">
                        Ödeme Bilgisi
                      </span>
                      <p className="mt-1">
                        {order.paymentMethod || 'Kredi / Banka Kartı'}
                      </p>
                      {order.cardLastFour && (
                        <p className="text-gray-500">Kart Sonu: •••• {order.cardLastFour}</p>
                      )}
                      <p className="mt-2 font-medium text-gray-800">
                        Aktif Toplam: <span className="font-bold text-brand-navy">${order.total.toFixed(2)}</span>
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </main>
  )
}

export default Orders
