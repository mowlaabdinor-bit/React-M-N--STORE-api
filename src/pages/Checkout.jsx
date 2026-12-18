import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createOrder } from '../api/orderService'
import FormField from '../components/FormField'
import SuccessModal from '../components/SuccessModal'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import {
  FREE_SHIPPING_UNDER_LIMIT,
  calculateShippingCost,
} from '../utils/pricing'
import { initialCheckoutValues, validateCheckout } from '../utils/validators'

function validateCard(values) {
  const errors = {}

  if (!values.cardName.trim()) {
    errors.cardName = 'Kart sahibinin adı boş bırakılamaz.'
  }

  const rawNumber = values.cardNumber.replace(/\s/g, '')
  if (!rawNumber) {
    errors.cardNumber = 'Kart numarası boş bırakılamaz.'
  } else if (!/^\d{16}$/.test(rawNumber)) {
    errors.cardNumber = 'Kart numarası 16 haneli olmalıdır.'
  }

  if (!values.cardExpiry.trim()) {
    errors.cardExpiry = 'Son kullanma tarihi boş bırakılamaz.'
  } else if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(values.cardExpiry)) {
    errors.cardExpiry = 'Geçerli bir tarih girin (AA/YY).'
  }

  if (!values.cardCvv.trim()) {
    errors.cardCvv = 'CVV boş bırakılamaz.'
  } else if (!/^\d{3}$/.test(values.cardCvv)) {
    errors.cardCvv = 'CVV 3 haneli olmalıdır.'
  }

  return errors
}

function Checkout() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { items, totalItems, totalPrice, clearCart } = useCart()

  const [values, setValues] = useState(() => ({
    ...initialCheckoutValues,
    fullName: user?.name ?? '',
    email: user?.email ?? '',
  }))
  const [touched, setTouched] = useState({})
  const [paymentMethod, setPaymentMethod] = useState('card')
  const [cardValues, setCardValues] = useState({
    cardName: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
  })
  const [cardTouched, setCardTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [order, setOrder] = useState(null)

  const shippingCost = calculateShippingCost(totalPrice)
  const hasFreeShipping = shippingCost === 0
  const grandTotal = Number((totalPrice + shippingCost).toFixed(2))

  const errors = validateCheckout(values)
  const cardErrors = paymentMethod === 'card' ? validateCard(cardValues) : {}

  const errorFor = (name) => (touched[name] || submitted ? errors[name] : '')
  const cardErrorFor = (name) =>
    cardTouched[name] || submitted ? cardErrors[name] : ''

  const handleChange = (e) => {
    const { name, value } = e.target
    setValues((prev) => ({ ...prev, [name]: value }))
  }

  const handleBlur = (e) => {
    const { name } = e.target
    setTouched((prev) => ({ ...prev, [name]: true }))
  }

  const handleCardNumberChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16)
    const formatted = raw.match(/.{1,4}/g)?.join(' ') || raw
    setCardValues((prev) => ({ ...prev, cardNumber: formatted }))
  }

  const handleCardExpiryChange = (e) => {
    let raw = e.target.value.replace(/\D/g, '').slice(0, 4)
    if (raw.length >= 3) {
      raw = `${raw.slice(0, 2)}/${raw.slice(2)}`
    }
    setCardValues((prev) => ({ ...prev, cardExpiry: raw }))
  }

  const handleCardCvvChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 3)
    setCardValues((prev) => ({ ...prev, cardCvv: raw }))
  }

  const handleCardNameChange = (e) => {
    setCardValues((prev) => ({ ...prev, cardName: e.target.value }))
  }

  const handleCardBlur = (e) => {
    const { name } = e.target
    setCardTouched((prev) => ({ ...prev, [name]: true }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return

    setSubmitted(true)

    const errorKeys = Object.keys(errors)
    if (errorKeys.length > 0) {
      document.querySelector(`[name="${errorKeys[0]}"]`)?.focus()
      return
    }

    if (paymentMethod === 'card') {
      const cardErrorKeys = Object.keys(cardErrors)
      if (cardErrorKeys.length > 0) {
        document.querySelector(`[name="${cardErrorKeys[0]}"]`)?.focus()
        return
      }
    }

    setSubmitting(true)
    await new Promise((resolve) => setTimeout(resolve, 1200))

    const cleanAddress = values.address.trim()
    const cleanCity = values.city.trim()
    const cleanPostalCode = values.postalCode.trim()
    const fullShippingAddress = [
      cleanAddress,
      [cleanCity, cleanPostalCode].filter(Boolean).join(' / '),
    ]
      .filter(Boolean)
      .join(', ')

    const newOrder = {
      id: `MS-${Date.now().toString().slice(-8)}`,
      date: new Date().toISOString(),
      itemCount: totalItems,
      total: totalPrice,
      shippingCost,
      totalAmount: grandTotal,
      status: 'Hazırlanıyor',
      paymentMethod: paymentMethod === 'card' ? 'Kredi / Banka Kartı' : 'Kapıda Ödeme',
      cardLastFour:
        paymentMethod === 'card'
          ? cardValues.cardNumber.replace(/\s/g, '').slice(-4)
          : null,
      phone: values.phone.trim(),
      shippingAddress: fullShippingAddress,
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        price: item.price,
        quantity: item.quantity,
        thumbnail: item.thumbnail,
        category: item.category || '',
        variant: item.variant || null,
        variantLabel: item.variantLabel || null,
      })),
      customer: {
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        city: cleanCity,
        postalCode: cleanPostalCode,
        address: cleanAddress,
      },
    }

    const savedOrder = await createOrder({ order: newOrder, user })

    setOrder(savedOrder)
    clearCart()
    setSubmitting(false)
  }

  const handleCloseModal = () => {
    setOrder(null)
    navigate('/')
  }

  if (items.length === 0 && !order) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Sepetin boş
        </h1>
        <p className="mb-6 text-gray-500">
          Sipariş verebilmek için önce sepetine ürün eklemelisin.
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
        to="/cart"
        className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-brand-orange hover:underline"
      >
        ← Sepete dön
      </Link>

      <h1 className="mb-6 text-3xl font-bold text-gray-900">
        Teslimat ve Ödeme
      </h1>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div>
            <h2 className="mb-4 text-lg font-semibold text-gray-900">
              Teslimat Bilgileri
            </h2>

            <div className="space-y-4">
              <FormField
                label="Ad Soyad"
                name="fullName"
                value={values.fullName}
                onChange={handleChange}
                onBlur={handleBlur}
                error={errorFor('fullName')}
                autoComplete="name"
                placeholder="Ayşe Yılmaz"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="E-posta"
                  name="email"
                  type="email"
                  value={values.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={errorFor('email')}
                  autoComplete="email"
                  placeholder="ayse@site.com"
                />
                <FormField
                  label="Telefon"
                  name="phone"
                  type="tel"
                  value={values.phone}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={errorFor('phone')}
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="05XX XXX XX XX"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Şehir"
                  name="city"
                  value={values.city}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={errorFor('city')}
                  autoComplete="address-level1"
                  placeholder="Ankara"
                />
                <FormField
                  label="Posta Kodu"
                  name="postalCode"
                  value={values.postalCode}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  error={errorFor('postalCode')}
                  autoComplete="postal-code"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="06000"
                />
              </div>

              <FormField
                label="Açık Adres"
                name="address"
                multiline
                value={values.address}
                onChange={handleChange}
                onBlur={handleBlur}
                error={errorFor('address')}
                autoComplete="street-address"
                placeholder="Mahalle, sokak, bina ve daire no"
              />
            </div>
          </div>

          {/* Ödeme Yöntemi */}
          <div className="border-t border-gray-200 pt-6">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">
              Ödeme Yöntemi
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                  paymentMethod === 'card'
                    ? 'border-brand-orange bg-brand-orange/5 ring-2 ring-brand-orange/20'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="card"
                  checked={paymentMethod === 'card'}
                  onChange={() => setPaymentMethod('card')}
                  className="h-4 w-4 accent-[#ff7a00]"
                />
                <div>
                  <span className="block font-medium text-gray-900">
                    💳 Kredi / Banka Kartı
                  </span>
                  <span className="block text-xs text-gray-500">
                    Online güvenli ödeme
                  </span>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                  paymentMethod === 'cod'
                    ? 'border-brand-orange bg-brand-orange/5 ring-2 ring-brand-orange/20'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="h-4 w-4 accent-[#ff7a00]"
                />
                <div>
                  <span className="block font-medium text-gray-900">
                    💵 Kapıda Ödeme
                  </span>
                  <span className="block text-xs text-gray-500">
                    Nakit veya kartla teslimatta
                  </span>
                </div>
              </label>
            </div>

            {paymentMethod === 'card' ? (
              <div className="mt-4 space-y-4 rounded-xl border border-gray-200 bg-gray-50/75 p-4">
                <FormField
                  label="Kart Üzerindeki İsim"
                  name="cardName"
                  value={cardValues.cardName}
                  onChange={handleCardNameChange}
                  onBlur={handleCardBlur}
                  error={cardErrorFor('cardName')}
                  autoComplete="cc-name"
                  placeholder="Ahmet Yılmaz"
                />

                <FormField
                  label="Kart Numarası"
                  name="cardNumber"
                  value={cardValues.cardNumber}
                  onChange={handleCardNumberChange}
                  onBlur={handleCardBlur}
                  error={cardErrorFor('cardNumber')}
                  autoComplete="cc-number"
                  inputMode="numeric"
                  placeholder="4543 1234 5678 9010"
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    label="Son Kullanma (AA/YY)"
                    name="cardExpiry"
                    value={cardValues.cardExpiry}
                    onChange={handleCardExpiryChange}
                    onBlur={handleCardBlur}
                    error={cardErrorFor('cardExpiry')}
                    autoComplete="cc-exp"
                    inputMode="numeric"
                    placeholder="12/28"
                  />
                  <FormField
                    label="CVV"
                    name="cardCvv"
                    type="password"
                    maxLength={3}
                    value={cardValues.cardCvv}
                    onChange={handleCardCvvChange}
                    onBlur={handleCardBlur}
                    error={cardErrorFor('cardCvv')}
                    autoComplete="cc-csc"
                    inputMode="numeric"
                    placeholder="123"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-800">
                <p className="font-semibold">Kapıda Ödeme Bilgilendirmesi:</p>
                <p className="mt-1">
                  Siparişinizi teslim alırken kargo görevlisine nakit veya POS cihazı üzerinden kartla ödeme yapabilirsiniz.
                </p>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-lg bg-brand-orange px-6 py-3 font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Ödeme işleniyor...' : 'Siparişi Onayla'}
          </button>
        </form>

        {/* Sipariş özeti */}
        <aside className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="mb-4 text-lg font-bold text-gray-900">
            Sipariş Özeti
          </h2>

          <ul className="space-y-3 text-sm">
            {items.map((item) => (
              <li
                key={item.cartKey || item.id}
                className="flex justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-gray-700">
                    {item.title}{' '}
                    <span className="text-gray-400">× {item.quantity}</span>
                  </span>
                  {item.variant && (
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {item.variantLabel ? `${item.variantLabel}: ` : ''}
                      {item.variant}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-medium text-gray-900">
                  ${(item.price * item.quantity).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>

          <div className="my-4 border-t border-gray-200" />

          <dl className="space-y-2 text-sm text-gray-600">
            <div className="flex justify-between">
              <dt>Ara Toplam</dt>
              <dd className="font-medium text-gray-900">
                ${totalPrice.toFixed(2)}
              </dd>
            </div>
            <div className="flex justify-between">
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

          <p className="mt-2 text-[11px] text-gray-500">
            {hasFreeShipping
              ? `$${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} altı siparişlerde kargo ücretsizdir.`
              : `$${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} ve üzeri siparişlerde sabit kargo uygulanır.`}
          </p>

          <div className="my-4 border-t border-gray-200" />

          <div className="flex justify-between text-lg font-bold text-gray-900">
            <span>Genel Toplam</span>
            <span className="text-brand-navy">${grandTotal.toFixed(2)}</span>
          </div>
        </aside>
      </div>

      {order && <SuccessModal order={order} onClose={handleCloseModal} />}
    </main>
  )
}

export default Checkout
