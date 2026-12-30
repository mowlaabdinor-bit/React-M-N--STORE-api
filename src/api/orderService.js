import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { calculateShippingCost } from '../utils/pricing'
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

function isMissingRpcError(error) {
  const msg = String(error?.message || '').toLowerCase()
  return (
    error?.code === 'PGRST202' ||
    error?.code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  )
}

function getItemStockUnits(item) {
  const qty = Math.max(0, Number(item?.quantity) || 0)
  const mult = Math.max(1, Number(item?.multiplier) || 1)
  return Math.max(0, Math.ceil(qty * mult))
}

function computeOrderTotals(items) {
  const list = Array.isArray(items) ? items : []
  const activeItems = list.filter((item) => !item?.isCancelled)
  const subtotal = Number(
    activeItems
      .reduce(
        (sum, item) => sum + (Number(item?.price) || 0) * (Number(item?.quantity) || 0),
        0,
      )
      .toFixed(2),
  )
  const shippingCost = Number(calculateShippingCost(subtotal).toFixed(2))
  const totalAmount = Number((subtotal + shippingCost).toFixed(2))
  const itemCount = activeItems.reduce(
    (sum, item) => sum + (Number(item?.quantity) || 0),
    0,
  )
  return { activeItems, subtotal, shippingCost, totalAmount, itemCount }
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

        const stockUsed = getItemStockUnits(item)
        const nextStock = Math.max(0, productRow.stock - stockUsed)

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

async function restoreProductStocks(items) {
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

        const restoreUnits = getItemStockUnits(item)
        const { error: updateError } = await supabase
          .from('products')
          .update({ stock: productRow.stock + restoreUnits })
          .eq('id', item.id)

        if (updateError) {
          console.warn(`Stok iade edilemedi (ürün #${item.id}):`, updateError)
        }
      } catch (err) {
        console.warn(`Stok iade hatası (ürün #${item.id}):`, err)
      }
    }),
  )
}

export async function createOrder({ order, user }) {
  const localOrder = { ...order }
  const { subtotal, shippingCost, totalAmount, itemCount } = computeOrderTotals(
    order.items,
  )
  localOrder.subtotal = subtotal
  localOrder.shippingCost = shippingCost
  localOrder.totalAmount = totalAmount
  localOrder.total = totalAmount
  localOrder.itemCount = itemCount

  if (isSupabaseConfigured && supabase) {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession()
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('Sipariş oluşturmak için lütfen giriş yapın.')
    }

    const paymentMethodCode =
      order.payment_method === 'cash_on_delivery' ||
      order.paymentMethod === 'Kapıda Ödeme'
        ? 'cash_on_delivery'
        : 'card'
    const paymentStatusCode =
      paymentMethodCode === 'card' ? 'paid' : 'pending'

    const userEmail = (user?.email || sessionData.session.user.email || order.customer?.email || '')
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

    const rpcRes = await supabase.rpc('create_order_atomic', {
      p_user_email: userEmail,
      p_customer_name: customerName,
      p_phone: phone || null,
      p_shipping_address: shippingAddress || null,
      p_items: order.items,
      p_payment_method: paymentMethodCode,
    })

    if (!rpcRes.error && rpcRes.data) {
      localOrder.id = String(rpcRes.data.id)
      localOrder.supabaseId = rpcRes.data.id
      localOrder.totalAmount = Number(rpcRes.data.total_amount ?? totalAmount)
      localOrder.total = localOrder.totalAmount
      localOrder.shippingCost = Number(rpcRes.data.shipping_cost ?? shippingCost)
      localOrder.payment_method = rpcRes.data.payment_method || paymentMethodCode
      localOrder.payment_status = rpcRes.data.payment_status || paymentStatusCode
      if (Array.isArray(rpcRes.data.items)) {
        localOrder.items = rpcRes.data.items
      }
    } else if (rpcRes.error && !isMissingRpcError(rpcRes.error)) {
      throw new Error(rpcRes.error.message || 'Sipariş oluşturulamadı.')
    } else {
      const { data, error } = await supabase
        .from('orders')
        .insert([
          {
            user_email: userEmail,
            customer_name: customerName,
            phone: phone || null,
            shipping_address: shippingAddress || null,
            items: order.items,
            total_amount: totalAmount,
            shipping_cost: shippingCost,
            payment_method: paymentMethodCode,
            payment_status: paymentStatusCode,
            status: 'Hazırlanıyor',
            created_at: order.date,
          },
        ])
        .select()
        .single()

      if (error || !data) {
        throw new Error(
          `Sipariş veritabanına kaydedilemedi: ${error?.message || 'Bilinmeyen hata'}`,
        )
      }

      localOrder.id = String(data.id)
      localOrder.supabaseId = data.id
      localOrder.payment_method = data.payment_method || paymentMethodCode
      localOrder.payment_status = data.payment_status || paymentStatusCode
      await decrementProductStocks(order.items)
    }
  } else if (import.meta.env.PROD) {
    throw new Error('Sipariş servisi yapılandırılmamış.')
  }

  saveOrderLocally(localOrder, user)
  return localOrder
}

function mapSupabaseOrderRow(row, localBySupabaseId, fallbackName, fallbackEmail) {
  const matchedLocal = localBySupabaseId.get(String(row.id))
  const items = Array.isArray(row.items) ? row.items : []
  const { subtotal, itemCount } = computeOrderTotals(items)
  const shippingCost = Number(row.shipping_cost ?? 0)
  const totalAmount = Number(row.total_amount ?? subtotal + shippingCost)

  return {
    id: String(row.id),
    supabaseId: row.id,
    date: row.created_at || matchedLocal?.date || new Date().toISOString(),
    status: row.status || 'Hazırlanıyor',
    subtotal,
    total: totalAmount,
    totalAmount,
    shippingCost,
    items,
    itemCount,
    paymentMethod:
      row.payment_method === 'cash_on_delivery'
        ? 'Kapıda Ödeme'
        : row.payment_method === 'card'
          ? 'Kart (Demo)'
          : matchedLocal?.paymentMethod,
    payment_method: row.payment_method || matchedLocal?.payment_method || 'card',
    payment_status:
      row.payment_status ||
      matchedLocal?.payment_status ||
      (row.status === 'İptal Edildi'
        ? 'refunded'
        : row.payment_method === 'cash_on_delivery'
          ? 'pending'
          : 'paid'),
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

export async function updateOrderInStore({
  orderId,
  targetOrder,
  updater,
  user,
  cancelItemIndex = null,
}) {
  const key = getOrderStorageKey(user)
  const currentLocal = readJSON(key, [])
  const localList = Array.isArray(currentLocal) ? currentLocal : []

  let updatedTarget = updater(targetOrder)
  const supabaseOrderId =
    targetOrder?.supabaseId ??
    (targetOrder?.source === 'supabase' ? targetOrder.id : null)

  if (isSupabaseConfigured && supabase && supabaseOrderId !== null) {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession()
    if (sessionError || !sessionData?.session?.user) {
      throw new Error('Bu işlem için lütfen giriş yapın.')
    }

    const rpcRes = await supabase.rpc('cancel_order_or_item', {
      p_order_id: Number(supabaseOrderId),
      p_item_index: cancelItemIndex,
    })

    if (!rpcRes.error && rpcRes.data) {
      const localBySupabaseId = new Map()
      for (const ord of localList) {
        if (ord?.supabaseId !== undefined && ord?.supabaseId !== null) {
          localBySupabaseId.set(String(ord.supabaseId), ord)
        }
      }
      updatedTarget = mapSupabaseOrderRow(
        rpcRes.data,
        localBySupabaseId,
        user?.name,
        user?.email,
      )
    } else if (rpcRes.error && !isMissingRpcError(rpcRes.error)) {
      throw new Error(rpcRes.error.message || 'Sipariş iptal edilemedi.')
    } else {
      const nextPaymentStatus =
        updatedTarget.status === 'İptal Edildi'
          ? 'refunded'
          : updatedTarget.payment_status ||
            (updatedTarget.payment_method === 'cash_on_delivery'
              ? 'pending'
              : 'paid')
      const { error } = await supabase
        .from('orders')
        .update({
          items: updatedTarget.items,
          shipping_cost: Number((updatedTarget.shippingCost ?? 0).toFixed(2)),
          total_amount: Number(
            (updatedTarget.totalAmount ?? updatedTarget.total ?? 0).toFixed(2),
          ),
          payment_status: nextPaymentStatus,
          status: updatedTarget.status,
        })
        .eq('id', supabaseOrderId)

      if (error) {
        throw new Error(`Sipariş güncellenemedi: ${error.message}`)
      }

      const prevItems = Array.isArray(targetOrder?.items) ? targetOrder.items : []
      const nextItems = Array.isArray(updatedTarget?.items)
        ? updatedTarget.items
        : []
      const newlyCancelled = nextItems.filter(
        (item, idx) => item?.isCancelled && !prevItems[idx]?.isCancelled,
      )
      if (newlyCancelled.length > 0) {
        await restoreProductStocks(newlyCancelled)
      }
    }
  }

  const nextLocal = localList.map((ord) => {
    const matchesLocal =
      ord.id === orderId ||
      (ord.supabaseId !== undefined &&
        String(ord.supabaseId) === String(orderId))
    return matchesLocal ? updatedTarget : ord
  })
  writeJSON(key, nextLocal)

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
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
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
    paymentMethod: row.payment_method || 'card',
    paymentStatus:
      row.payment_status ||
      (row.status === 'İptal Edildi'
        ? 'refunded'
        : row.payment_method === 'cash_on_delivery'
          ? 'pending'
          : 'paid'),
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

  if (status === 'İptal Edildi') {
    const rpcRes = await supabase.rpc('cancel_order_or_item', {
      p_order_id: Number(orderId),
      p_item_index: null,
    })

    if (!rpcRes.error && rpcRes.data) {
      return normalizeAdminOrderRow(rpcRes.data)
    }

    if (rpcRes.error && !isMissingRpcError(rpcRes.error)) {
      throw new Error(`Sipariş iptal edilemedi: ${rpcRes.error.message}`)
    }
  }

  const updatePayload =
    status === 'İptal Edildi'
      ? { status, payment_status: 'refunded' }
      : { status }

  const { data, error } = await supabase
    .from('orders')
    .update(updatePayload)
    .eq('id', orderId)
    .select()
    .single()

  if (error) {
    throw new Error(`Sipariş durumu güncellenemedi: ${error.message}`)
  }

  return normalizeAdminOrderRow(data)
}

let orderChannelSeq = 0

export function subscribeToOrders({ userEmail, onChange }) {
  if (!isSupabaseConfigured || !supabase || typeof onChange !== 'function') {
    return () => {}
  }

  orderChannelSeq += 1
  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${orderChannelSeq}`

  const normalizedEmail = userEmail ? userEmail.trim().toLowerCase() : null
  const channelName = normalizedEmail
    ? `orders-user-${normalizedEmail}-${uniqueId}`
    : `orders-admin-all-${uniqueId}`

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
