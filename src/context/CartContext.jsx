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

const STORAGE_KEY = 'mini-store-cart'

const CartContext = createContext(null)

// LocalStorage'dan güvenli okuma
function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []

    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    // Bozuk kayıtları ele ve eski sepet öğelerini normalize et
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

// LocalStorage'a güvenli yazma
function saveCart(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch (err) {
    console.error('Sepet kaydedilemedi:', err)
  }
}

function getTotalProductQty(items, productId) {
  return items
    .filter((item) => item.id === productId)
    .reduce((sum, item) => sum + item.quantity, 0)
}

function matchesItemKey(item, keyOrId) {
  return item.cartKey === keyOrId || item.id === keyOrId
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { product, quantity, variantValue } = action.payload
      const resolved = resolveVariantSelection(product, variantValue)
      const cartKey = buildCartKey(product.id, resolved.variant)
      const currentProductQty = getTotalProductQty(state, product.id)
      const availableToAdd = Math.max(0, product.stock - currentProductQty)
      const qtyToAdd = Math.min(quantity, availableToAdd)

      if (qtyToAdd <= 0) return state

      const existing = state.find((item) => item.cartKey === cartKey)

      if (existing) {
        return state.map((item) =>
          item.cartKey === cartKey
            ? {
                ...item,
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
          thumbnail: product.thumbnail,
          stock: product.stock,
          quantity: qtyToAdd,
        },
      ]
    }

    case 'INCREASE': {
      const target = state.find((item) => matchesItemKey(item, action.payload))
      if (!target) return state
      const totalForProduct = getTotalProductQty(state, target.id)
      if (totalForProduct >= target.stock) return state

      return state.map((item) =>
        matchesItemKey(item, action.payload)
          ? { ...item, quantity: item.quantity + 1 }
          : item,
      )
    }

    case 'DECREASE':
      // Adet 1'in altına düşerse ürün sepetten çıkar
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

      const duplicate = state.find((item) => item.cartKey === nextKey)
      if (duplicate) {
        return state
          .map((item) =>
            item.cartKey === nextKey
              ? {
                  ...item,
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
  // Lazy initializer: LocalStorage sadece ilk render'da okunur
  const [items, dispatch] = useReducer(cartReducer, undefined, loadCart)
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

  // Sepet her değiştiğinde kalıcı hâle getir
  useEffect(() => {
    saveCart(items)
  }, [items])

  // Başka sekmede yapılan sepet değişikliklerini senkronize et
  useEffect(() => {
    function handleStorage(e) {
      if (e.key === STORAGE_KEY) {
        dispatch({ type: 'REPLACE', payload: loadCart() })
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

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
        dispatch({
          type: 'ADD',
          payload: { product, quantity, variantValue },
        })
        showToast('Ürün sepete eklendi ✓')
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
      getQuantity: (productId) => getTotalProductQty(items, productId),
    }
  }, [items, showToast])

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

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart yalnızca CartProvider içinde kullanılabilir')
  }
  return context
}
