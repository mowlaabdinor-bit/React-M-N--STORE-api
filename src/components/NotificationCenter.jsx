import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getOrdersForUser, subscribeToOrders } from '../api/orderService'
import { getMyAnsweredQuestions } from '../api/questionService'
import { useFavorites } from '../context/FavoritesContext'
import { readJSON, writeJSON } from '../utils/storage'

function getSeenKey(userId) {
  return `seen-notifications-${userId}`
}

function loadSeenIds(userId) {
  if (!userId) return []
  const data = readJSON(getSeenKey(userId), [])
  return Array.isArray(data) ? data.filter((id) => typeof id === 'string') : []
}

function formatPaymentStatus(paymentStatus, orderStatus) {
  if (orderStatus === 'İptal Edildi' || paymentStatus === 'refunded') {
    return 'İade Edildi'
  }
  if (paymentStatus === 'pending') {
    return 'Ödeme Bekleniyor'
  }
  return 'Ödendi'
}

function getTypeStyle(type) {
  if (type === 'question') {
    return {
      icon: '💬',
      wrapper: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if (type === 'stock') {
    return {
      icon: '⚠️',
      wrapper: 'bg-amber-50 text-amber-700 border-amber-200',
    }
  }
  return {
    icon: '📦',
    wrapper: 'bg-blue-50 text-blue-700 border-blue-200',
  }
}

function NotificationCenter({ user }) {
  const navigate = useNavigate()
  const { items: favorites } = useFavorites()
  const containerRef = useRef(null)

  const [open, setOpen] = useState(false)
  const [orders, setOrders] = useState([])
  const [answeredQuestions, setAnsweredQuestions] = useState([])
  const [seenIds, setSeenIds] = useState(() => loadSeenIds(user?.id))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    const fetchAll = () => {
      Promise.all([
        getOrdersForUser({ user }).catch(() => []),
        getMyAnsweredQuestions().catch(() => []),
      ]).then(([orderList, questionList]) => {
        if (!active) return
        setOrders(Array.isArray(orderList) ? orderList : [])
        setAnsweredQuestions(Array.isArray(questionList) ? questionList : [])
        setLoading(false)
      })
    }

    fetchAll()
    const unsubscribe = subscribeToOrders({
      userEmail: user.email,
      onChange: fetchAll,
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [user])

  useEffect(() => {
    if (!open) return undefined

    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const notifications = useMemo(() => {
    const orderItems = orders.slice(0, 10).map((order) => {
      const paymentLabel = formatPaymentStatus(
        order.payment_status,
        order.status,
      )
      return {
        id: `order-${order.id}-${order.status}-${order.payment_status || ''}`,
        type: 'order',
        title: `Sipariş #${order.id}`,
        summary: `${order.status || 'Hazırlanıyor'} • ${paymentLabel}`,
        to: '/orders',
        date: order.date || '',
      }
    })

    const questionItems = answeredQuestions.slice(0, 10).map((q) => ({
      id: `question-${q.id}-${String(q.answer || '').length}`,
      type: 'question',
      title: 'Sorunuz Yanıtlandı',
      summary: q.productTitle
        ? `${q.productTitle}: ${q.answer}`
        : q.answer,
      to: `/product/${q.productId}`,
      date: q.createdAt || '',
    }))

    const stockItems = (favorites || [])
      .filter((item) => typeof item.stock === 'number' && item.stock > 0 && item.stock < 5)
      .map((item) => ({
        id: `stock-${item.id}-${item.stock}`,
        type: 'stock',
        title: 'Stoğu azaldı',
        summary: `${item.title} için son ${item.stock} adet kaldı.`,
        to: `/product/${item.id}`,
        date: '',
      }))

    return [...stockItems, ...questionItems, ...orderItems]
  }, [orders, answeredQuestions, favorites])

  const seenSet = useMemo(() => new Set(seenIds), [seenIds])
  const unreadCount = useMemo(
    () => notifications.filter((n) => !seenSet.has(n.id)).length,
    [notifications, seenSet],
  )

  const persistSeen = (nextList) => {
    const unique = Array.from(new Set(nextList)).slice(-200)
    setSeenIds(unique)
    writeJSON(getSeenKey(user.id), unique)
  }

  const markAsRead = (id) => {
    if (seenSet.has(id)) return
    persistSeen([...seenIds, id])
  }

  const markAllAsRead = () => {
    if (notifications.length === 0) return
    persistSeen([...seenIds, ...notifications.map((n) => n.id)])
  }

  const handleNotificationClick = (item) => {
    markAsRead(item.id)
    setOpen(false)
    navigate(item.to)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Bildirimler, ${unreadCount} okunmamış`}
        aria-expanded={open}
        className="relative inline-flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-white transition hover:bg-white/10 sm:px-3"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Bildirim Merkezi"
          className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-gray-100 bg-brand-navy px-4 py-3 text-white">
            <div>
              <h2 className="text-sm font-bold">Bildirim Merkezi</h2>
              <p className="text-[11px] text-blue-200">
                {unreadCount > 0
                  ? `${unreadCount} okunmamış bildirim`
                  : 'Tüm bildirimler okundu'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20"
              >
                Tümünü okundu işaretle
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <p className="p-6 text-center text-xs text-gray-500">
                Bildirimler yükleniyor...
              </p>
            ) : notifications.length === 0 ? (
              <p className="p-6 text-center text-xs text-gray-500">
                Henüz yeni bildiriminiz yok.
              </p>
            ) : (
              notifications.map((item) => {
                const isUnread = !seenSet.has(item.id)
                const style = getTypeStyle(item.type)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      isUnread ? 'bg-brand-orange/5' : 'bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm ${style.wrapper}`}
                    >
                      {style.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-brand-navy">
                          {item.title}
                        </span>
                        {isUnread && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">
                        {item.summary}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationCenter
