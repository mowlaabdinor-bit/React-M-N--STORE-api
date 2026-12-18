import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FREE_SHIPPING_UNDER_LIMIT,
  STANDARD_SHIPPING_FEE,
} from '../utils/pricing'

const SUPPORT_EMAIL = 'destek@somminimall.com'

const SUPPORT_TOPICS = {
  faq: {
    title: 'Sıkça Sorulan Sorular',
    items: [
      {
        heading: 'Siparişimi nasıl takip edebilirim?',
        detail:
          'Üst menüdeki "Siparişlerim" bağlantısı üzerinden aktif ve geçmiş tüm siparişlerinizin durumunu anlık olarak görüntüleyebilirsiniz.',
      },
      {
        heading: 'Hangi ödeme yöntemleri destekleniyor?',
        detail:
          'Ödeme adımında Kredi / Banka Kartı veya Kapıda Ödeme seçeneklerinden dilediğinizi tercih edebilirsiniz.',
      },
      {
        heading: 'Sepetteki ürünlerimin stok durumu kontrol ediliyor mu?',
        detail:
          'Evet, ürün stok sınırına göre sepet adedi otomatik olarak korunur ve güncel fiyatlarla hesaplanır.',
      },
    ],
  },
  shipping: {
    title: 'Kargo ve İade Bilgisi',
    items: [
      {
        heading: 'Ücretsiz Kargo Koşulları',
        detail: `$${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} altındaki tüm siparişlerde kargo tamamen ücretsizdir. $${FREE_SHIPPING_UNDER_LIMIT.toFixed(2)} ve üzeri siparişlerde ise tek seferlik $${STANDARD_SHIPPING_FEE.toFixed(2)} sabit kargo ücreti uygulanır.`,
      },
      {
        heading: 'Teslimat Süresi',
        detail:
          'Onaylanan siparişleriniz 24 saat içinde özenle hazırlanarak kargoya teslim edilir.',
      },
      {
        heading: 'Kolay İade',
        detail:
          'Teslimat tarihinden itibaren 14 gün içinde kullanılmamış ve ambalajı bozulmamış ürünlerde ücretsiz iade desteği sağlanır.',
      },
    ],
  },
  contact: {
    title: 'İletişim ve Müşteri Desteği',
    items: [
      {
        heading: 'E-posta Desteği',
        detail:
          'Sipariş, kargo ve ürün sorularınız için destek ekibimize doğrudan e-posta gönderebilirsiniz.',
      },
      {
        heading: 'Çalışma Saatleri',
        detail: 'Hafta içi 09:00 – 18:00 saatleri arasında hizmet verilmektedir.',
      },
    ],
  },
}

const navLinkClass =
  'inline-flex items-center text-sm text-slate-300 transition-colors duration-200 hover:text-brand-orange'

function Footer() {
  const [activeTopic, setActiveTopic] = useState(null)
  const [copiedEmail, setCopiedEmail] = useState(false)
  const copyTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!activeTopic) return

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setActiveTopic(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTopic])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(SUPPORT_EMAIL)
      } else {
        const tempInput = document.createElement('input')
        tempInput.value = SUPPORT_EMAIL
        document.body.appendChild(tempInput)
        tempInput.select()
        document.execCommand('copy')
        document.body.removeChild(tempInput)
      }

      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      setCopiedEmail(true)
      copyTimerRef.current = setTimeout(() => {
        setCopiedEmail(false)
      }, 2000)
    } catch (err) {
      console.error('E-posta kopyalanamadı:', err)
    }
  }

  const modalContent = activeTopic ? SUPPORT_TOPICS[activeTopic] : null

  return (
    <>
      <footer className="mt-12 border-t border-white/10 bg-brand-navy text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:py-12">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3 lg:gap-12">
            {/* 1. Sütun: Marka Kimliği */}
            <div className="space-y-3">
              <Link
                to="/"
                onClick={scrollToTop}
                className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white transition-colors duration-200 hover:text-brand-orange"
              >
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-brand-orange" />
                Som Mini Mall
              </Link>
              <p className="max-w-sm text-sm leading-relaxed text-slate-300/90">
                Elektronikten modaya, kozmetikten ev yaşam ürünlerine kadar
                seçkin kategorilerde uygun fiyatlı ve güvenilir alışveriş
                deneyimi.
              </p>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs font-medium text-blue-100">
                <span aria-hidden="true" className="text-brand-orange">
                  ✓
                </span>
                Kurumsal &amp; Güvenilir Alışveriş Altyapısı
              </p>
            </div>

            {/* 2. Sütun: Hızlı Navigasyon */}
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-white">
                Hızlı Bağlantılar
              </h2>
              <ul className="space-y-2.5">
                <li>
                  <Link to="/" onClick={scrollToTop} className={navLinkClass}>
                    Ana Sayfa
                  </Link>
                </li>
                <li>
                  <Link to="/" onClick={scrollToTop} className={navLinkClass}>
                    Kategoriler &amp; Ürünler
                  </Link>
                </li>
                <li>
                  <Link
                    to="/cart"
                    onClick={scrollToTop}
                    className={navLinkClass}
                  >
                    Sepetim
                  </Link>
                </li>
                <li>
                  <Link
                    to="/orders"
                    onClick={scrollToTop}
                    className={navLinkClass}
                  >
                    Siparişlerim
                  </Link>
                </li>
              </ul>
            </div>

            {/* 3. Sütun: Müşteri Destek ve Bilgi */}
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-white">
                Müşteri Desteği
              </h2>
              <ul className="space-y-2.5">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTopic('faq')}
                    className={`${navLinkClass} cursor-pointer text-left`}
                  >
                    Sıkça Sorulan Sorular
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTopic('shipping')}
                    className={`${navLinkClass} cursor-pointer text-left`}
                  >
                    Kargo &amp; İade Bilgisi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTopic('contact')}
                    className={`${navLinkClass} cursor-pointer text-left`}
                  >
                    İletişim
                  </button>
                </li>
                <li className="flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className={`${navLinkClass} font-medium text-blue-100`}
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    aria-label="Destek e-posta adresini kopyala"
                    className="cursor-pointer rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:border-brand-orange/60 hover:bg-brand-orange/20"
                  >
                    {copiedEmail ? 'Kopyalandı ✓' : 'Kopyala'}
                  </button>
                </li>
                <li className="pt-0.5 text-xs text-slate-400">
                  Destek Saatleri: Hafta içi 09:00 – 18:00
                </li>
              </ul>
            </div>
          </div>

          {/* Alt Telif ve Durum Satırı */}
          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-center text-xs text-slate-400 sm:flex-row sm:text-left">
            <p>© 2026 Som Mini Mall. Tüm hakları saklıdır.</p>
            <a
              href="https://mowlatech.site"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-slate-300 transition-colors hover:text-brand-orange hover:underline"
            >
              Geliştirici: Mowlid Abdinor — mowlatech.site
            </a>
            <p className="font-medium text-slate-300">
              Güvenli Alışveriş • Hızlı Sipariş
            </p>
          </div>
        </div>
      </footer>

      {/* Müşteri Destek Bilgi Penceresi */}
      {modalContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Bilgi penceresini kapat"
            onClick={() => setActiveTopic(null)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-support-modal-title"
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between bg-brand-navy px-5 py-4 text-white">
              <h3
                id="footer-support-modal-title"
                className="text-base font-semibold sm:text-lg"
              >
                {modalContent.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                aria-label="Pencereyi kapat"
                className="cursor-pointer rounded-lg px-2 py-1 text-sm text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 p-5 text-sm text-gray-600">
              {modalContent.items.map((item) => (
                <div
                  key={item.heading}
                  className="rounded-xl border border-gray-100 bg-slate-50 p-3.5"
                >
                  <p className="mb-1 font-semibold text-brand-navy">
                    {item.heading}
                  </p>
                  <p className="leading-relaxed text-gray-600">{item.detail}</p>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                <div className="flex items-center gap-2">
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-orange hover:underline"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="cursor-pointer rounded-md border border-gray-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-brand-navy transition hover:bg-slate-100"
                  >
                    {copiedEmail ? 'Kopyalandı ✓' : 'Kopyala'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTopic(null)}
                  className="cursor-pointer rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110 sm:text-sm"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default Footer
