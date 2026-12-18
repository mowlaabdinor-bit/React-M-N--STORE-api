import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { readJSON, writeJSON } from '../utils/storage'

export function getOrderStorageKey(user) {
  return user?.id ? `mini-store-orders-${user.id}` : 'mini-store-orders-guest'
}

function saveOrderLocally(order, user) {
  const key = getOrderStorageKey(user)
  const prevOrders = readJSON(key, [])
  const nextOrders = Array.isArray(prevOrders) ? [order, ...prevOrders] : [order]
  writeJSON(key, nextOrders)
  return nextOrders
}

async function decrementProductStocks(items) {
  if (!isSupabaseConfigured || !supabase || !Array.isArray(items)) return

  await Promise.allSettled(
    items.map(async (item) => {
      try {
        const { data: productRow, error: fetchError } = await supabase
          .from('products')
          .select('id, stock')
          .eq('id', item.id)
          .maybeSingle()

        if (fetchError || !productRow || typeof productRow.stock !== 'number') {
          return
        }

        const quantity = Number(item.quantity) || 0
        const nextStock = Math.max(0, productRow.stock - quantity)

        const { error: updateError } = await supabase
          .from('products')
          .update({ stock: nextStock })
          .eq('id', item.id)

        if (updateError) {
          console.warn(`Stok güncellenemedi (ürün #${item.id}):`, updateError)
        }
      } catch (err) {
        console.warn(`Stok güncelleme hatası (ürün #${item.id}):`, err)
      }
    }),
  )
}

export async function createOrder({ order, user }) {
  const localOrder = { ...order }

  if (isSupabaseConfigured && supabase) {
    try {
      const userEmail = (user?.email || order.customer?.email || '')
        .trim()
        .toLowerCase()
      const customerName = (order.customer?.fullName || user?.name || '').trim()
      const phone = (order.phone || order.customer?.phone || '').trim()
      const shippingAddress = (
        order.shippingAddress ||
        [
          order.customer?.address?.trim(),
          [order.customer?.city?.trim(), order.customer?.postalCode?.trim()]
            .filter(Boolean)
            .join(' / '),
        ]
          .filter(Boolean)
          .join(', ')
      ).trim()

      const { data, error } = await supabase
        .from('orders')
        .insert([
          {
            user_email: userEmail,
            customer_name: customerName,
            phone: phone || null,
            shipping_address: shippingAddress || null,
            items: order.items,
            total_amount: Number(
              (order.totalAmount ?? order.total ?? 0).toFixed(2),
            ),
            shipping_cost: Number((order.shippingCost ?? 0).toFixed(2)),
            status: 'Hazırlanıyor',
            created_at: order.date,
          },
        ])
        .select()
        .single()

      if (!error && data) {
        localOrder.supabaseId = data.id
      } else if (error) {
        console.warn(
          'Supabase sipariş kaydı yapılamadı, yerel kayıt kullanılıyor:',
          error,
        )
      }

      await decrementProductStocks(order.items)
    } catch (err) {
      console.warn('Supabase sipariş işlemi sırasında hata:', err)
    }
  }

  saveOrderLocally(localOrder, user)
  return localOrder
}

function mapSupabaseOrderRow(row, localBySupabaseId, fallbackName, fallbackEmail) {
  const matchedLocal = localBySupabaseId.get(String(row.id))
  const items = Array.isArray(row.items) ? row.items : []
  const activeItems = items.filter((item) => !item.isCancelled)
  const itemCount = activeItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 1),
    0,
  )

  return {
    id: String(row.id),
    supabaseId: row.id,
    date: row.created_at || matchedLocal?.date || new Date().toISOString(),
    status: row.status || 'Hazırlanıyor',
    total: Number(row.total_amount ?? 0),
    shippingCost: Number(row.shipping_cost ?? 0),
    items,
    itemCount,
    paymentMethod: matchedLocal?.paymentMethod,
    cardLastFour: matchedLocal?.cardLastFour,
    customer: {
      ...(matchedLocal?.customer || {}),
      fullName:
        row.customer_name ||
        matchedLocal?.customer?.fullName ||
        fallbackName ||
        '',
      email: row.user_email || fallbackEmail || '',
      phone: row.phone || matchedLocal?.customer?.phone || '',
      address: matchedLocal?.customer?.address || row.shipping_address || '',
    },
    phone: row.phone || matchedLocal?.customer?.phone || null,
    shipping_address:
      row.shipping_address || matchedLocal?.shippingAddress || null,
    source: 'supabase',
  }
}

export async function getOrdersForUser({ user }) {
  if (!user) return []

  const key = getOrderStorageKey(user)
  const localOrdersRaw = readJSON(key, [])
  const localOrders = Array.isArray(localOrdersRaw) ? localOrdersRaw : []

  if (isSupabaseConfigured && supabase && user.email) {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('user_email', user.email.trim().toLowerCase())
        .order('created_at', { ascending: false })

      if (!error && Array.isArray(data)) {
        const localBySupabaseId = new Map()
        for (const ord of localOrders) {
          if (ord?.supabaseId !== undefined && ord?.supabaseId !== null) {
            localBySupabaseId.set(String(ord.supabaseId), ord)
          }
        }

        const supabaseIds = new Set(data.map((row) => String(row.id)))
        const mappedSupabaseOrders = data.map((row) =>
          mapSupabaseOrderRow(row, localBySupabaseId, user.name, user.email),
        )

        const unsyncedLocalOrders = localOrders.filter(
          (ord) =>
            !ord?.supabaseId || !supabaseIds.has(String(ord.supabaseId)),
        )

        return [...mappedSupabaseOrders, ...unsyncedLocalOrders].sort(
          (a, b) => new Date(b.date) - new Date(a.date),
        )
      }
    } catch (err) {
      console.warn(
        'Supabase siparişleri çekilemedi, yerel geçmiş gösteriliyor:',
        err,
      )
    }
  }

  return localOrders
}

export async function updateOrderInStore({ orderId, targetOrder, updater, user }) {
  const key = getOrderStorageKey(user)
  const currentLocal = readJSON(key, [])
  const localList = Array.isArray(currentLocal) ? currentLocal : []

  const updatedTarget = updater(targetOrder)
  const nextLocal = localList.map((ord) => {
    const matchesLocal =
      ord.id === orderId ||
      (ord.supabaseId !== undefined &&
        String(ord.supabaseId) === String(orderId))
    return matchesLocal ? updater(ord) : ord
  })
  writeJSON(key, nextLocal)

  const supabaseOrderId = targetOrder?.supabaseId ?? (targetOrder?.source === 'supabase' ? targetOrder.id : null)

  if (isSupabaseConfigured && supabase && supabaseOrderId !== null) {
    try {
      const { error } = await supabase
        .from('orders')
        .update({
          items: updatedTarget.items,
          total_amount: Number((updatedTarget.total ?? 0).toFixed(2)),
          status: updatedTarget.status,
        })
        .eq('id', supabaseOrderId)

      if (error) {
        console.warn('Supabase sipariş güncelleme hatası:', error)
      }
    } catch (err) {
      console.warn('Supabase sipariş güncelleme sırasında hata:', err)
    }
  }

  return updatedTarget
}

export const ORDER_STATUS_OPTIONS = [
  'Hazırlanıyor',
  'Kargoda',
  'Teslim Edildi',
  'İptal Edildi',
]

function normalizeAdminOrderRow(row) {
  const items = Array.isArray(row.items) ? row.items : []
  const activeItems = items.filter((item) => !item.isCancelled)
  const itemCount = activeItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 1),
    0,
  )

  return {
    id: row.id,
    userEmail: row.user_email || '',
    customerName: row.customer_name || 'Müşteri',
    phone: row.phone || null,
    shipping_address: row.shipping_address || null,
    items,
    itemCount,
    totalAmount: Number(row.total_amount ?? 0),
    shippingCost: Number(row.shipping_cost ?? 0),
    status: row.status || 'Hazırlanıyor',
    createdAt: row.created_at || new Date().toISOString(),
  }
}

export async function getAllOrders() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış.')
  }

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .range(0, 999)

  if (error) {
    throw new Error(`Siparişler yüklenemedi: ${error.message}`)
  }

  return (data || []).map(normalizeAdminOrderRow)
}

export async function updateOrderStatus(orderId, status) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış.')
  }

  const { data, error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId)
    .select()
    .single()

  if (error) {
    throw new Error(`Sipariş durumu güncellenemedi: ${error.message}`)
  }

  return normalizeAdminOrderRow(data)
}

export function subscribeToOrders({ userEmail, onChange }) {
  if (!isSupabaseConfigured || !supabase || typeof onChange !== 'function') {
    return () => {}
  }

  const normalizedEmail = userEmail ? userEmail.trim().toLowerCase() : null
  const channelName = normalizedEmail
    ? `orders-user-${normalizedEmail}`
    : 'orders-admin-all'

  const filterConfig = normalizedEmail
    ? {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `user_email=eq.${normalizedEmail}`,
      }
    : {
        event: '*',
        schema: 'public',
        table: 'orders',
      }

  const channel = supabase
    .channel(channelName)
    .on('postgres_changes', filterConfig, () => {
      onChange()
    })
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
