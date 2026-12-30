import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { buildCartKey, resolveVariantSelection } from '../utils/variants'
import { useAuth } from './AuthContext'

const STORAGE_KEY_PREFIX = 'mini-store-cart-'

const CartContext = createContext(null)

function getCartStorageKey(userId) {
  return userId ? `${STORAGE_KEY_PREFIX}${userId}` : null
}

function loadCart(storageKey) {
  if (!storageKey) return []
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return []

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'number' &&
          typeof item.price === 'number' &&
          Number.isInteger(item.quantity) &&
          item.quantity > 0,
      )
      .map((item) => ({
        ...item,
        basePrice: Number(item.basePrice ?? item.price),
        cartKey: item.cartKey || buildCartKey(item.id, item.variant),
      }))
  } catch {
    return []
  }
}

function saveCart(storageKey, items) {
  if (!storageKey) return
  try {
    localStorage.setItem(storageKey, JSON.stringify(items))
  } catch (err) {
    console.error('Sepet kaydedilemedi:', err)
  }
}

function getItemMultiplier(item) {
  const mult = Number(item?.multiplier)
  if (Number.isFinite(mult) && mult > 0) return mult
  const resolved = resolveVariantSelection(
    {
      title: item?.title,
      category: item?.category,
      price: item?.basePrice ?? item?.price ?? 0,
      basePrice: item?.basePrice ?? item?.price ?? 0,
    },
    item?.variant,
  )
  return Number(resolved?.multiplier) > 0 ? Number(resolved.multiplier) : 1
}

function getTotalProductStockUsed(items, productId) {
  return items
    .filter((item) => item.id === productId)
    .reduce((sum, item) => sum + item.quantity * getItemMultiplier(item), 0)
}

function matchesItemKey(item, keyOrId) {
  return item.cartKey === keyOrId || item.id === keyOrId
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { product, quantity, variantValue } = action.payload
      const resolved = resolveVariantSelection(product, variantValue)
      const multiplier = Number(resolved?.multiplier) > 0 ? Number(resolved.multiplier) : 1
      const cartKey = buildCartKey(product.id, resolved.variant)
      const currentUsed = getTotalProductStockUsed(state, product.id)
      const availableUnits = Math.max(0, Number(product.stock ?? 0) - currentUsed)
      const maxQtyToAdd = Math.floor(availableUnits / multiplier)
      const qtyToAdd = Math.min(Math.max(0, quantity), maxQtyToAdd)

      if (qtyToAdd <= 0) return state

      const existing = state.find((item) => item.cartKey === cartKey)

      if (existing) {
        return state.map((item) =>
          item.cartKey === cartKey
            ? {
                ...item,
                multiplier,
                stockUnit: resolved.stockUnit,
                quantity: item.quantity + qtyToAdd,
              }
            : item,
        )
      }

      return [
        ...state,
        {
          cartKey,
          id: product.id,
          title: product.title,
          category: product.category || '',
          basePrice: resolved.basePrice,
          price: resolved.unitPrice,
          variant: resolved.variant,
          variantLabel: resolved.variantLabel,
          stockUnit: resolved.stockUnit,
          multiplier,
          thumbnail: product.thumbnail,
          stock: product.stock,
          quantity: qtyToAdd,
        },
      ]
    }

    case 'INCREASE': {
      const target = state.find((item) => matchesItemKey(item, action.payload))
      if (!target) return state
      const targetMult = getItemMultiplier(target)
      const usedForProduct = getTotalProductStockUsed(state, target.id)
      if (usedForProduct + targetMult > Number(target.stock ?? 0)) return state

      return state.map((item) =>
        matchesItemKey(item, action.payload)
          ? { ...item, multiplier: targetMult, quantity: item.quantity + 1 }
          : item,
      )
    }

    case 'DECREASE':

      return state
        .map((item) =>
          matchesItemKey(item, action.payload)
            ? { ...item, quantity: item.quantity - 1 }
            : item,
        )
        .filter((item) => item.quantity > 0)

    case 'UPDATE_VARIANT': {
      const { cartKey, nextVariant } = action.payload
      const target = state.find((item) => matchesItemKey(item, cartKey))
      if (!target) return state

      const resolved = resolveVariantSelection(
        {
          title: target.title,
          category: target.category,
          price: target.basePrice ?? target.price,
          basePrice: target.basePrice ?? target.price,
        },
        nextVariant,
      )
      const nextKey = buildCartKey(target.id, resolved.variant)
      if (nextKey === target.cartKey) return state

      const nextMult = Number(resolved?.multiplier) > 0 ? Number(resolved.multiplier) : 1
      const otherUsed = state
        .filter((item) => item.id === target.id && item.cartKey !== target.cartKey)
        .reduce((sum, item) => sum + item.quantity * getItemMultiplier(item), 0)
      const maxStock = Number(target.stock ?? 0)
      if (otherUsed + target.quantity * nextMult > maxStock) return state

      const duplicate = state.find((item) => item.cartKey === nextKey)
      if (duplicate) {
        return state
          .map((item) =>
            item.cartKey === nextKey
              ? {
                  ...item,
                  multiplier: nextMult,
                  stockUnit: resolved.stockUnit,
                  quantity: item.quantity + target.quantity,
                }
              : item,
          )
          .filter((item) => item.cartKey !== target.cartKey)
      }

      return state.map((item) =>
        item.cartKey === target.cartKey
          ? {
              ...item,
              cartKey: nextKey,
              variant: resolved.variant,
              variantLabel: resolved.variantLabel,
              stockUnit: resolved.stockUnit,
              multiplier: nextMult,
              price: resolved.unitPrice,
            }
          : item,
      )
    }

    case 'REMOVE':
      return state.filter((item) => !matchesItemKey(item, action.payload))

    case 'REPLACE':
      return action.payload

    case 'CLEAR':
      return []

    default:
      return state
  }
}

export function CartProvider({ children }) {
  const { user, openAuthModal } = useAuth()
  const storageKey = getCartStorageKey(user?.id)
  const [items, dispatch] = useReducer(cartReducer, storageKey, loadCart)
  const prevStorageKeyRef = useRef(storageKey)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((message = 'Ürün sepete eklendi ✓') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setToast(message)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
    }, 2800)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey
      dispatch({
        type: 'REPLACE',
        payload: storageKey ? loadCart(storageKey) : [],
      })
      return
    }
    if (storageKey) {
      saveCart(storageKey, items)
    }
  }, [storageKey, items])

  useEffect(() => {
    if (!storageKey) return undefined
    function handleStorage(e) {
      if (e.key === storageKey) {
        dispatch({ type: 'REPLACE', payload: loadCart(storageKey) })
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [storageKey])

  const value = useMemo(() => {
    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
    const totalPrice = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    )

    return {
      items,
      totalItems,
      totalPrice,
      showToast,
      addToCart: (product, quantity = 1, variantValue = null) => {
        if (!user) {
          showToast('Sepete eklemek için lütfen giriş yapın.')
          openAuthModal('login')
          return false
        }
        const safeQty = Math.floor(Number(quantity))
        if (!Number.isFinite(Number(quantity)) || safeQty <= 0) {
          return false
        }
        const resolved = resolveVariantSelection(product, variantValue)
        const mult = Number(resolved?.multiplier) > 0 ? Number(resolved.multiplier) : 1
        const used = getTotalProductStockUsed(items, product.id)
        if (used + safeQty * mult > Number(product.stock ?? 0)) {
          showToast('Yetersiz stok: seçilen miktar mevcut stoğu aşıyor')
          return false
        }
        dispatch({
          type: 'ADD',
          payload: { product, quantity: safeQty, variantValue },
        })
        showToast('Ürün sepete eklendi ✓')
        return true
      },
      increaseQuantity: (cartKey) =>
        dispatch({ type: 'INCREASE', payload: cartKey }),
      decreaseQuantity: (cartKey) =>
        dispatch({ type: 'DECREASE', payload: cartKey }),
      updateItemVariant: (cartKey, nextVariant) =>
        dispatch({
          type: 'UPDATE_VARIANT',
          payload: { cartKey, nextVariant },
        }),
      removeFromCart: (cartKey) =>
        dispatch({ type: 'REMOVE', payload: cartKey }),
      clearCart: () => dispatch({ type: 'CLEAR' }),
      getQuantity: (productId) => getTotalProductStockUsed(items, productId),
    }
  }, [items, showToast, user, openAuthModal])

  return (
    <CartContext.Provider value={value}>
      {children}
      {toast && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-3 text-sm font-medium text-white shadow-xl ring-1 ring-white/10"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Bildirimi kapat"
            className="ml-2 text-xs text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </aside>
      )}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart yalnızca CartProvider içinde kullanılabilir')
  }
  return context
}
