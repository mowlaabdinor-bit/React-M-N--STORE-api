import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getOrderStorageKey,
  getOrdersForUser,
  subscribeToOrders,
  updateOrderInStore,
} from '../api/orderService'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { calculateShippingCost } from '../utils/pricing'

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
    case 'Teslim Edildi':
      return (
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          Teslim Edildi
        </span>
      )
    case 'Kargoda':
      return (
        <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          Kargoda
        </span>
      )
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
  const { user, authReady, logout, openAuthModal } = useAuth()
  const storageKey = getOrderStorageKey(user)
  const userKey = user ? `${user.id}:${user.email}` : null

  const [ordersState, setOrdersState] = useState({ key: null, list: [] })
  const [expandedOrders, setExpandedOrders] = useState({})
  const [refreshing, setRefreshing] = useState(false)
  const [ordersError, setOrdersError] = useState('')

  const loading = Boolean(userKey && ordersState.key !== userKey)
  const orders = userKey && ordersState.key === userKey ? ordersState.list : []

  const refreshOrders = useCallback(
    async ({ showSpinner = false } = {}) => {
      if (!user || !userKey) return
      if (showSpinner) setRefreshing(true)
      setOrdersError('')
      try {
        const list = await getOrdersForUser({ user })
        setOrdersState({ key: userKey, list })
      } catch (err) {
        setOrdersError(err?.message || 'Siparişler yüklenirken bir hata oluştu.')
      } finally {
        if (showSpinner) setRefreshing(false)
      }
    },
    [user, userKey],
  )

  useEffect(() => {
    if (!user || !userKey) return undefined
    let active = true

    const safeReload = () => {
      getOrdersForUser({ user })
        .then((list) => {
          if (active) {
            setOrdersError('')
            setOrdersState({ key: userKey, list })
          }
        })
        .catch((err) => {
          if (active) {
            setOrdersError(err?.message || 'Siparişler yüklenirken bir hata oluştu.')
          }
        })
    }

    safeReload()

    function handleStorage(e) {
      if (e.key === storageKey) {
        safeReload()
      }
    }

    function handleVisibilityOrFocus() {
      if (document.visibilityState === 'visible') {
        safeReload()
      }
    }

    const unsubscribeRealtime = subscribeToOrders({
      userEmail: user.email,
      onChange: safeReload,
    })

    window.addEventListener('storage', handleStorage)
    window.addEventListener('focus', handleVisibilityOrFocus)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)

    return () => {
      active = false
      unsubscribeRealtime()
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
    }
  }, [user, userKey, storageKey])

  const toggleDetails = (orderId) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }))
  }

  const handleCancelItem = async (orderId, itemIndex) => {
    const confirmed = window.confirm(
      'Bu ürünü siparişinizden iptal etmek istediğinize emin misiniz?',
    )
    if (!confirmed) return

    const targetOrder = orders.find((o) => o.id === orderId)
    if (!targetOrder) return

    const updater = (ord) => {
      const updatedItems = (ord.items || []).map((item, idx) =>
        idx === itemIndex ? { ...item, isCancelled: true } : item,
      )

      const activeItems = updatedItems.filter((i) => !i.isCancelled)
      const cancelledItems = updatedItems.filter((i) => i.isCancelled)

      const newSubtotal = Number(
        activeItems
          .reduce(
            (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
            0,
          )
          .toFixed(2),
      )
      const newShipping = Number(calculateShippingCost(newSubtotal).toFixed(2))
      const newTotalAmount = Number((newSubtotal + newShipping).toFixed(2))
      const newItemCount = activeItems.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0),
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
        subtotal: newSubtotal,
        shippingCost: newShipping,
        total: newTotalAmount,
        totalAmount: newTotalAmount,
        itemCount: newItemCount,
        status: newStatus,
      }
    }

    setOrdersError('')
    try {
      const updatedOrder = await updateOrderInStore({
        orderId,
        targetOrder,
        updater,
        user,
        cancelItemIndex: itemIndex,
      })

      setOrdersState((prev) => ({
        ...prev,
        list: prev.list.map((ord) => (ord.id === orderId ? updatedOrder : ord)),
      }))
    } catch (err) {
      setOrdersError(err?.message || 'Ürün iptal edilirken bir hata oluştu.')
    }
  }

  const handleCancelEntireOrder = async (orderId) => {
    const confirmed = window.confirm(
      'Bu siparişin tamamını iptal etmek istediğinize emin misiniz?',
    )
    if (!confirmed) return

    const targetOrder = orders.find((o) => o.id === orderId)
    if (!targetOrder) return

    const updater = (ord) => {
      const updatedItems = (ord.items || []).map((item) => ({
        ...item,
        isCancelled: true,
      }))
      return {
        ...ord,
        items: updatedItems,
        subtotal: 0,
        shippingCost: 0,
        total: 0,
        totalAmount: 0,
        itemCount: 0,
        status: 'İptal Edildi',
      }
    }

    setOrdersError('')
    try {
      const updatedOrder = await updateOrderInStore({
        orderId,
        targetOrder,
        updater,
        user,
        cancelItemIndex: null,
      })

      setOrdersState((prev) => ({
        ...prev,
        list: prev.list.map((ord) => (ord.id === orderId ? updatedOrder : ord)),
      }))
    } catch (err) {
      setOrdersError(err?.message || 'Sipariş iptal edilirken bir hata oluştu.')
    }
  }

  if (!authReady) {
    return <Loader text="Hesap bilgileri yükleniyor..." />
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand-navy/5 text-3xl">
            🔐
          </div>
          <h1 className="mb-2 text-2xl font-bold text-brand-navy sm:text-3xl">
            Hesabınız ve Siparişleriniz
          </h1>
          <p className="mx-auto mb-8 max-w-md text-sm leading-relaxed text-gray-600 sm:text-base">
            Geçmiş siparişlerinizi görüntülemek, sipariş durumunuzu takip etmek
            ve profil bilgilerinize erişmek için lütfen giriş yapın.
          </p>

          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="cursor-pointer rounded-lg bg-brand-orange px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 sm:text-base"
            >
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-brand-navy transition hover:bg-gray-50 sm:text-base"
            >
              Kayıt Ol
            </button>
          </div>

          <div className="mt-6 border-t border-gray-100 pt-5">
            <Link
              to="/"
              className="text-sm font-medium text-brand-orange hover:underline"
            >
              ← Alışverişe Devam Et
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const displayName = user.name || user.email || 'Kullanıcı'
  const userInitial = displayName.charAt(0).toUpperCase()

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-orange hover:underline"
      >
        ← Alışverişe Devam Et
      </Link>

      <section
        aria-label="Hesap Bilgileri"
        className="mb-8 flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6"
      >
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xl font-bold text-white shadow-sm">
            {userInitial}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-bold text-brand-navy sm:text-xl">
                {displayName}
              </h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                Aktif Oturum
              </span>
            </div>
            <p className="truncate text-sm text-gray-500">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-gray-100 bg-slate-50 px-4 py-2 text-center">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-gray-500">
              Toplam Sipariş
            </span>
            <span className="text-lg font-bold text-brand-navy">
              {orders.length}
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="cursor-pointer rounded-lg border border-red-200 bg-white px-4 py-2.5 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 sm:text-sm"
          >
            Çıkış Yap
          </button>
        </div>
      </section>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
          Siparişlerim{' '}
          <span className="text-lg font-normal text-gray-400">
            ({orders.length})
          </span>
        </h2>

        <button
          type="button"
          onClick={() => refreshOrders({ showSpinner: true })}
          disabled={loading || refreshing}
          className="cursor-pointer rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-brand-navy shadow-sm transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        >
          {refreshing ? 'Yenileniyor...' : '↻ Durumu Yenile'}
        </button>
      </div>

      {ordersError && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {ordersError}
        </p>
      )}

      {loading ? (
        <Loader text="Siparişler yükleniyor..." />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-sm">
          <div className="mb-4 text-5xl">📦</div>
          <h3 className="mb-2 text-xl font-bold text-gray-900">
            Henüz siparişin yok
          </h3>
          <p className="mb-6 text-sm text-gray-500 sm:text-base">
            Verdiğin siparişler ve güncel kargo durumları burada listelenecektir.
          </p>
          <Link
            to="/"
            className="inline-block rounded-lg bg-brand-orange px-6 py-3 font-semibold text-white transition hover:brightness-110"
          >
            Alışverişe başla
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const isExpanded = !!expandedOrders[order.id]
            const isCancelable =
              order.status === 'Hazırlanıyor' ||
              order.status === 'Kısmen İptal Edildi' ||
              !order.status

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 bg-gray-50/75 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div>
                      <span className="block text-xs text-gray-500">
                        Sipariş No
                      </span>
                      <span className="font-mono font-semibold text-brand-navy">
                        #{order.id}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-gray-500">Tarih</span>
                      <span className="text-gray-700">
                        {formatDate(order.date)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {renderStatusBadge(order.status)}

                    <span className="text-base font-bold text-brand-navy">
                      ${Number(order.total ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-gray-600">
                    <span>{order.itemCount} adet aktif ürün</span>
                    {typeof order.shippingCost === 'number' && (
                      <>
                        <span>•</span>
                        <span className="text-xs text-gray-500">
                          Kargo:{' '}
                          {order.shippingCost === 0
                            ? 'Ücretsiz'
                            : `$${order.shippingCost.toFixed(2)}`}
                        </span>
                      </>
                    )}
                    {order.paymentMethod && (
                      <>
                        <span>•</span>
                        <span className="text-xs text-gray-500">
                          {order.paymentMethod}
                          {order.cardLastFour
                            ? ` (•••• ${order.cardLastFour})`
                            : ''}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isCancelable && (
                      <button
                        type="button"
                        onClick={() => handleCancelEntireOrder(order.id)}
                        className="cursor-pointer rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50"
                      >
                        Siparişi İptal Et
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleDetails(order.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                    >
                      <span>{isExpanded ? 'Detayı Gizle' : 'Detayı Gör'}</span>
                      <span aria-hidden="true">{isExpanded ? '▲' : '▼'}</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 p-5">
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                        Sipariş Edilen Ürünler
                      </h3>
                      <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100 bg-gray-50/40 p-2">
                        {order.items?.map((item, idx) => {
                          const isItemCancelled = !!item.isCancelled
                          const lineTotal = item.price * item.quantity

                          return (
                            <li
                              key={`${item.id}-${item.variant || 'default'}-${idx}`}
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
                                  <div className="flex flex-wrap items-center gap-2">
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
                                    {item.variant && (
                                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-brand-navy">
                                        {item.variantLabel
                                          ? `${item.variantLabel}: `
                                          : ''}
                                        {item.variant}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-500">
                                    {item.quantity} adet × $
                                    {Number(item.price).toFixed(2)}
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
                                ) : isCancelable ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCancelItem(order.id, idx)
                                    }
                                    className="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50"
                                  >
                                    İptal Et
                                  </button>
                                ) : null}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </div>

                    <div className="grid gap-3 rounded-lg border border-gray-100 bg-gray-50/75 p-4 text-xs text-gray-600 sm:grid-cols-2">
                      <div>
                        <span className="block font-semibold text-gray-800">
                          Teslimat Bilgileri
                        </span>
                        <p className="mt-1">
                          {order.customer?.fullName || displayName}
                        </p>
                        {order.customer?.email && (
                          <p className="text-gray-500">{order.customer.email}</p>
                        )}
                        {order.customer?.address && (
                          <p>{order.customer.address}</p>
                        )}
                        {(order.customer?.city || order.customer?.postalCode) && (
                          <p>
                            {order.customer?.city}
                            {order.customer?.postalCode
                              ? ` / ${order.customer.postalCode}`
                              : ''}
                          </p>
                        )}
                        {order.customer?.phone && (
                          <p className="mt-1 text-gray-500">
                            Tel: {order.customer.phone}
                          </p>
                        )}
                      </div>

                      <div>
                        <span className="block font-semibold text-gray-800">
                          Ödeme ve Kargo Bilgisi
                        </span>
                        <p className="mt-1">
                          {order.paymentMethod || 'Kredi / Banka Kartı'}
                        </p>
                        {order.cardLastFour && (
                          <p className="text-gray-500">
                            Kart Sonu: •••• {order.cardLastFour}
                          </p>
                        )}
                        {typeof order.shippingCost === 'number' && (
                          <p className="mt-1 text-gray-500">
                            Kargo:{' '}
                            {order.shippingCost === 0
                              ? 'Ücretsiz'
                              : `$${order.shippingCost.toFixed(2)}`}
                          </p>
                        )}
                        <p className="mt-2 font-medium text-gray-800">
                          Aktif Toplam:{' '}
                          <span className="font-bold text-brand-navy">
                            ${Number(order.total ?? 0).toFixed(2)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}

export default Orders
