import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'

const BASE_URL = 'https://dummyjson.com'
const SUPABASE_CHECK_TTL_MS = 30_000

let supabaseProductsCache = {
  checkedAt: 0,
  available: false,
}
let pendingAvailabilityCheck = null

function createAbortError() {
  return new DOMException('İstek iptal edildi', 'AbortError')
}

function isAbortError(err) {
  return err?.name === 'AbortError'
}

function formatCategoryName(slug) {
  return String(slug)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function normalizeSupabaseProduct(row) {
  const images =
    Array.isArray(row.images) && row.images.length > 0
      ? row.images
      : row.thumbnail
        ? [row.thumbnail]
        : []

  return {
    id: row.id,
    title: row.title ?? '',
    description: row.description ?? '',
    price: Number(row.price ?? 0),
    discountPercentage: Number(
      row.discount_percentage ?? row.discountPercentage ?? 0,
    ),
    rating: Number(row.rating ?? 0),
    stock: Number(row.stock ?? 0),
    brand: row.brand ?? '',
    category: row.category ?? '',
    thumbnail: row.thumbnail || images[0] || '',
    images,
  }
}

export function invalidateProductsCache() {
  supabaseProductsCache = {
    checkedAt: 0,
    available: false,
  }
  pendingAvailabilityCheck = null
}

async function hasSupabaseProducts(signal) {
  if (!isSupabaseConfigured || !supabase) return false
  if (signal?.aborted) throw createAbortError()

  const now = Date.now()
  if (now - supabaseProductsCache.checkedAt < SUPABASE_CHECK_TTL_MS) {
    return supabaseProductsCache.available
  }

  if (!pendingAvailabilityCheck) {
    pendingAvailabilityCheck = (async () => {
      try {
        const { count, error } = await supabase
          .from('products')
          .select('id', { count: 'exact', head: true })

        const available = !error && typeof count === 'number' && count > 0
        supabaseProductsCache = { checkedAt: Date.now(), available }
        return available
      } catch {
        supabaseProductsCache = { checkedAt: Date.now(), available: false }
        return false
      } finally {
        pendingAvailabilityCheck = null
      }
    })()
  }

  const available = await pendingAvailabilityCheck
  if (signal?.aborted) throw createAbortError()
  return available
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options)

  if (!res.ok) {
    throw new Error(`İstek başarısız oldu (HTTP ${res.status})`)
  }

  return res.json()
}

export async function getProducts({ limit = 1000, skip = 0, signal } = {}) {
  const safeSkip = Math.max(0, Number(skip) || 0)
  const safeLimit = Math.max(1, Number(limit) || 1000)

  if (await hasSupabaseProducts(signal)) {
    try {
      let query = supabase
        .from('products')
        .select('*', { count: 'exact' })
        .order('id', { ascending: true })
        .range(safeSkip, safeSkip + safeLimit - 1)

      if (signal) query = query.abortSignal(signal)

      const { data, count, error } = await query
      if (signal?.aborted) throw createAbortError()
      if (!error && Array.isArray(data)) {
        return {
          products: data.map(normalizeSupabaseProduct),
          total: count ?? data.length,
          skip: safeSkip,
          limit: safeLimit,
        }
      }
    } catch (err) {
      if (isAbortError(err)) throw err
      console.warn('Supabase ürünleri alınamadı, DummyJSON fallback kullanılıyor:', err)
    }
  }

  return request(`/products?limit=${safeLimit}&skip=${safeSkip}`, { signal })
}

export async function searchProducts(query, { limit = 1000, signal } = {}) {
  const safeLimit = Math.max(1, Number(limit) || 1000)

  if (await hasSupabaseProducts(signal)) {
    try {
      const safeQuery = String(query ?? '')
        .trim()
        .slice(0, 100)
        .replace(/[,()*]/g, ' ')
        .replace(/[\\.]/g, ' ')
        .replace(/%/g, '\\%')
        .replace(/_/g, '\\_')
        .replace(/\s+/g, ' ')
        .trim()

      if (!safeQuery) {
        return { products: [], total: 0, skip: 0, limit: safeLimit }
      }

      let dbQuery = supabase
        .from('products')
        .select('*', { count: 'exact' })
        .or(
          `title.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%,brand.ilike.%${safeQuery}%`,
        )
        .range(0, safeLimit - 1)

      if (signal) dbQuery = dbQuery.abortSignal(signal)

      const { data, count, error } = await dbQuery
      if (signal?.aborted) throw createAbortError()
      if (!error && Array.isArray(data)) {
        return {
          products: data.map(normalizeSupabaseProduct),
          total: count ?? data.length,
          skip: 0,
          limit: safeLimit,
        }
      }
    } catch (err) {
      if (isAbortError(err)) throw err
      console.warn('Supabase araması başarısız, DummyJSON fallback kullanılıyor:', err)
    }
  }

  return request(
    `/products/search?q=${encodeURIComponent(query)}&limit=${safeLimit}`,
    { signal },
  )
}

export async function getProductById(id, { signal } = {}) {
  if (await hasSupabaseProducts(signal)) {
    try {
      let dbQuery = supabase.from('products').select('*').eq('id', id).maybeSingle()
      if (signal) dbQuery = dbQuery.abortSignal(signal)

      const { data, error } = await dbQuery
      if (signal?.aborted) throw createAbortError()
      if (error) {
        throw new Error(`Ürün yüklenemedi: ${error.message}`)
      }
      if (!data) {
        throw new Error('Ürün bulunamadı.')
      }
      return normalizeSupabaseProduct(data)
    } catch (err) {
      if (isAbortError(err)) throw err
      throw err
    }
  }

  return request(`/products/${id}`, { signal })
}

async function fetchSupabaseCategories(signal) {
  let dbQuery = supabase.from('products').select('category').range(0, 999)
  if (signal) dbQuery = dbQuery.abortSignal(signal)

  const { data, error } = await dbQuery
  if (signal?.aborted) throw createAbortError()
  if (error || !Array.isArray(data)) return null

  const uniqueSlugs = Array.from(
    new Set(
      data
        .map((row) => row.category)
        .filter((cat) => typeof cat === 'string' && cat.trim().length > 0),
    ),
  ).sort((a, b) => a.localeCompare(b))

  return uniqueSlugs.map((slug) => ({
    slug,
    name: formatCategoryName(slug),
  }))
}

export async function getCategoryList({ signal } = {}) {
  if (await hasSupabaseProducts(signal)) {
    try {
      const categories = await fetchSupabaseCategories(signal)
      if (categories && categories.length > 0) return categories
    } catch (err) {
      if (isAbortError(err)) throw err
      console.warn('Supabase kategorileri alınamadı, DummyJSON fallback kullanılıyor:', err)
    }
  }

  const data = await request('/products/category-list', { signal })

  return data.map((item) => {
    if (typeof item === 'string') {
      return {
        slug: item,
        name: formatCategoryName(item),
      }
    }

    return { slug: item.slug, name: item.name }
  })
}

export async function getCategories({ signal } = {}) {
  if (await hasSupabaseProducts(signal)) {
    try {
      const categories = await fetchSupabaseCategories(signal)
      if (categories && categories.length > 0) return categories
    } catch (err) {
      if (isAbortError(err)) throw err
      console.warn('Supabase kategorileri alınamadı, DummyJSON fallback kullanılıyor:', err)
    }
  }

  const data = await request('/products/categories', { signal })

  return data.map((item) =>
    typeof item === 'string'
      ? { slug: item, name: item.replace(/-/g, ' ') }
      : { slug: item.slug, name: item.name },
  )
}

export async function getProductsByCategory(
  slug,
  { limit = 1000, signal } = {},
) {
  const safeLimit = Math.max(1, Number(limit) || 1000)

  if (await hasSupabaseProducts(signal)) {
    try {
      let dbQuery = supabase
        .from('products')
        .select('*', { count: 'exact' })
        .eq('category', slug)
        .range(0, safeLimit - 1)

      if (signal) dbQuery = dbQuery.abortSignal(signal)

      const { data, count, error } = await dbQuery
      if (signal?.aborted) throw createAbortError()
      if (!error && Array.isArray(data)) {
        return {
          products: data.map(normalizeSupabaseProduct),
          total: count ?? data.length,
          skip: 0,
          limit: safeLimit,
        }
      }
    } catch (err) {
      if (isAbortError(err)) throw err
      console.warn('Supabase kategori ürünleri alınamadı, DummyJSON fallback kullanılıyor:', err)
    }
  }

  return request(
    `/products/category/${encodeURIComponent(slug)}?limit=${safeLimit}`,
    { signal },
  )
}

function assertSupabaseConfigured() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmamış.')
  }
}

function buildProductPayload(input) {
  const thumbnail = String(input.thumbnail ?? '').trim()
  const rawImages = Array.isArray(input.images)
    ? input.images.map((url) => String(url).trim()).filter(Boolean)
    : []
  const images =
    rawImages.length > 0 ? rawImages : thumbnail ? [thumbnail] : []

  return {
    title: String(input.title ?? '').trim(),
    description: String(input.description ?? '').trim(),
    price: Number(Number(input.price ?? 0).toFixed(2)),
    discount_percentage: Number(
      Number(input.discountPercentage ?? input.discount_percentage ?? 0).toFixed(2),
    ),
    rating: Number(
      Math.min(5, Math.max(0, Number(input.rating ?? 4.5))).toFixed(2),
    ),
    stock: Math.max(0, Math.floor(Number(input.stock ?? 0))),
    brand: String(input.brand ?? '').trim(),
    category: String(input.category ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-'),
    thumbnail,
    images,
  }
}

async function getNextProductIdStart() {
  const { data } = await supabase
    .from('products')
    .select('id')
    .order('id', { ascending: false })
    .limit(1)
  const maxId = Number(data?.[0]?.id ?? 0)
  return Number.isFinite(maxId) ? maxId + 1 : Date.now()
}

export async function getAdminProducts({ signal } = {}) {
  assertSupabaseConfigured()
  if (signal?.aborted) throw createAbortError()

  let query = supabase
    .from('products')
    .select('*', { count: 'exact' })
    .order('id', { ascending: false })
    .range(0, 999)

  if (signal) query = query.abortSignal(signal)

  const { data, count, error } = await query
  if (signal?.aborted) throw createAbortError()

  if (error) {
    throw new Error(`Ürünler yüklenemedi: ${error.message}`)
  }

  return {
    products: (data || []).map(normalizeSupabaseProduct),
    total: count ?? (data?.length || 0),
  }
}

export async function createProduct(productInput) {
  assertSupabaseConfigured()
  const payload = buildProductPayload(productInput)

  let { data, error } = await supabase
    .from('products')
    .insert([payload])
    .select()
    .single()

  if (error && (error.code === '23502' || /null value in column "id"/i.test(error.message))) {
    const nextId = await getNextProductIdStart()
    const retry = await supabase
      .from('products')
      .insert([{ id: nextId, ...payload }])
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) {
    throw new Error(`Ürün eklenemedi: ${error.message}`)
  }

  invalidateProductsCache()
  return normalizeSupabaseProduct(data)
}

export async function updateProduct(id, productInput) {
  assertSupabaseConfigured()
  const payload = buildProductPayload(productInput)

  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw new Error(`Ürün güncellenemedi: ${error.message}`)
  }

  invalidateProductsCache()
  return normalizeSupabaseProduct(data)
}

function extractStorageObjectPath(url) {
  const value = String(url ?? '').trim()
  if (!value) return null
  const marker = '/storage/v1/object/public/product-images/'
  const idx = value.indexOf(marker)
  if (idx === -1) return null
  const rawPath = value.slice(idx + marker.length).split('?')[0]
  return rawPath ? decodeURIComponent(rawPath) : null
}

export async function deleteProduct(id) {
  assertSupabaseConfigured()

  const { data: existing } = await supabase
    .from('products')
    .select('thumbnail, images')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) {
    throw new Error(`Ürün silinemedi: ${error.message}`)
  }

  if (existing) {
    const urls = [
      existing.thumbnail,
      ...(Array.isArray(existing.images) ? existing.images : []),
    ]
    const paths = Array.from(
      new Set(urls.map(extractStorageObjectPath).filter(Boolean)),
    )
    if (paths.length > 0) {
      const { error: removeError } = await supabase.storage
        .from('product-images')
        .remove(paths)
      if (removeError) {
        console.warn('Ürün görselleri silinemedi:', removeError)
      }
    }
  }

  invalidateProductsCache()
}

export async function uploadProductImage(file) {
  assertSupabaseConfigured()
  if (!file) {
    throw new Error('Lütfen yüklenecek bir görsel dosyası seçin.')
  }

  const maxSizeBytes = 5 * 1024 * 1024
  if (file.size > maxSizeBytes) {
    throw new Error('Görsel boyutu en fazla 5 MB olabilir.')
  }

  const mimeToExtensions = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/gif': ['gif'],
    'image/avif': ['avif'],
  }

  const allowedExtsForMime = file.type ? mimeToExtensions[file.type] : null
  if (!allowedExtsForMime) {
    throw new Error(
      'Yalnızca JPG, PNG, WEBP, GIF veya AVIF formatında görseller yüklenebilir.',
    )
  }

  const rawExt = file.name.includes('.') ? file.name.split('.').pop() : ''
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!ext || !allowedExtsForMime.includes(ext)) {
    throw new Error(
      'Dosya uzantısı ile görsel formatı uyuşmuyor. Lütfen geçerli bir görsel seçin.',
    )
  }
  const baseName =
    file.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .slice(0, 40) || 'product'

  const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${baseName}.${ext}`

  const { data, error } = await supabase.storage
    .from('product-images')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    })

  if (error) {
    throw new Error(`Görsel yüklenemedi: ${error.message}`)
  }

  const { data: publicUrlData } = supabase.storage
    .from('product-images')
    .getPublicUrl(data.path)

  if (!publicUrlData?.publicUrl) {
    throw new Error('Yüklenen görsel için public URL alınamadı.')
  }

  return publicUrlData.publicUrl
}

const SAMPLE_PRODUCT_TEMPLATES = [
  {
    title: 'AeroPulse Kablosuz ANC Kulaklık',
    brand: 'SoundCore',
    category: 'mobile-accessories',
    price: 129.99,
    discountPercentage: 15,
    stock: 24,
    rating: 4.8,
    description:
      'Aktif gürültü engelleme, 40 saat pil ömrü ve kristal netliğinde mikrofon sunan Bluetooth 5.3 kulaklık.',
  },
  {
    title: 'UltraBook Pro 14 M3 Dizüstü Bilgisayar',
    brand: 'NovaTech',
    category: 'laptops',
    price: 1199.0,
    discountPercentage: 8,
    stock: 11,
    rating: 4.9,
    description:
      '14 inç 2.8K OLED ekran, 16 GB RAM ve 512 GB NVMe SSD ile yüksek performanslı hafif dizüstü bilgisayar.',
  },
  {
    title: 'Horizon 5G Akıllı Telefon 256GB',
    brand: 'Aether',
    category: 'smartphones',
    price: 749.5,
    discountPercentage: 10,
    stock: 18,
    rating: 4.7,
    description:
      '120Hz AMOLED ekran, OIS destekli 50MP üçlü kamera ve 67W hızlı şarj destekli amiral gemisi telefon.',
  },
  {
    title: 'Kronos Safir Cam Otomatik Kol Saati',
    brand: 'Velora',
    category: 'mens-watches',
    price: 289.0,
    discountPercentage: 12,
    stock: 9,
    rating: 4.6,
    description:
      'Paslanmaz çelik kasa, çizilmeye dayanıklı safir cam ve 5 ATM su geçirmezlik özellikli klasik saat.',
  },
  {
    title: 'Milano Deri Omuz Çantası',
    brand: 'Lumina',
    category: 'womens-bags',
    price: 164.0,
    discountPercentage: 20,
    stock: 15,
    rating: 4.5,
    description:
      'Yumuşak dokulu hakiki deri, çok bölmeli iç tasarım ve ayarlanabilir askılı şık günlük çanta.',
  },
  {
    title: 'Solstice Polarize Güneş Gözlüğü',
    brand: 'RayVista',
    category: 'sunglasses',
    price: 89.9,
    discountPercentage: 5,
    stock: 32,
    rating: 4.4,
    description:
      'UV400 koruma sağlayan polarize camlar ve ultra hafif asetat çerçeve ile konforlu kullanım.',
  },
  {
    title: 'Nordic Seramik Masa Lambası',
    brand: 'HyggeHome',
    category: 'home-decoration',
    price: 74.5,
    discountPercentage: 10,
    stock: 14,
    rating: 4.7,
    description:
      'Mat seramik gövde ve keten abajur başlığı ile yaşam alanlarına sıcak bir atmosfer katar.',
  },
  {
    title: 'Barista Pro Dijital Kahve Değirmeni',
    brand: 'BrewCraft',
    category: 'kitchen-accessories',
    price: 112.0,
    discountPercentage: 14,
    stock: 19,
    rating: 4.8,
    description:
      '35 kademeli konik öğütücü ve dijital zamanlayıcı ile espresso veya filtre kahve için ideal öğütme.',
  },
  {
    title: 'Velocity Karbon Koşu Ayakkabısı',
    brand: 'StrideX',
    category: 'mens-shoes',
    price: 145.0,
    discountPercentage: 18,
    stock: 22,
    rating: 4.6,
    description:
      'Nefes alabilen örgü üst yüzey ve yüksek enerji geri dönüşümlü orta taban ile üstün koşu deneyimi.',
  },
  {
    title: 'Hyaluronik Nemlendirici Yüz Serumu 50ml',
    brand: 'DermaPure',
    category: 'skin-care',
    price: 38.5,
    discountPercentage: 10,
    stock: 40,
    rating: 4.9,
    description:
      'Üç farklı moleküler ağırlıkta hyaluronik asit ve B5 vitamini ile cildi derinlemesine nemlendirir.',
  },
  {
    title: 'Amalfi Citrus Eau de Parfum 100ml',
    brand: 'Maison Verde',
    category: 'fragrances',
    price: 96.0,
    discountPercentage: 12,
    stock: 17,
    rating: 4.7,
    description:
      'Bergamot, Akdeniz narenciyesi ve beyaz sedir notalarının ferahlatıcı ve kalıcı uyumu.',
  },
  {
    title: 'ErgoFlex Bel Destekli Çalışma Koltuğu',
    brand: 'OfficePlus',
    category: 'furniture',
    price: 329.0,
    discountPercentage: 15,
    stock: 7,
    rating: 4.6,
    description:
      'File sırt yapısı, 3D ayarlanabilir kolçaklar ve senkron yatış mekanizmasıyla uzun saatler boyu konfor.',
  },
  {
    title: 'ProGrip Kaymaz TPE Yoga Matı 6mm',
    brand: 'ZenFit',
    category: 'sports-accessories',
    price: 42.0,
    discountPercentage: 0,
    stock: 35,
    rating: 4.5,
    description:
      'Çift katmanlı yüksek yoğunluklu TPE malzeme ve taşıma askısı ile stüdyo ve ev antrenmanlarına uygun.',
  },
  {
    title: 'Canvas Slate 11 İnç Tablet',
    brand: 'NovaTech',
    category: 'tablets',
    price: 459.0,
    discountPercentage: 9,
    stock: 12,
    rating: 4.7,
    description:
      'Kalem uyumlu 2K IPS ekran, dörtlü stereo hoparlör ve 8000mAh batarya ile çizim ve medya keyfi.',
  },
  {
    title: 'Mekanik RGB Oyuncu Klavyesi (Red Switch)',
    brand: 'HyperKey',
    category: 'laptops',
    price: 94.99,
    discountPercentage: 16,
    stock: 28,
    rating: 4.8,
    description:
      'Hot-swap lineer kırmızı anahtarlar, alüminyum üst plaka ve özelleştirilebilir RGB aydınlatma.',
  },
  {
    title: 'Döküm Demir Sahan & Tava Seti (24cm)',
    brand: 'ChefMaster',
    category: 'kitchen-accessories',
    price: 84.0,
    discountPercentage: 11,
    stock: 16,
    rating: 4.8,
    description:
      'Isıyı eşit dağıtan kalın tabanlı emaye kaplı döküm demir tava, indüksiyon dahil tüm ocaklarla uyumlu.',
  },
  {
    title: 'Minimalist Kuvars Kadın Kol Saati',
    brand: 'Velora',
    category: 'womens-watches',
    price: 154.0,
    discountPercentage: 10,
    stock: 4,
    rating: 4.6,
    description:
      'Hasır paslanmaz çelik kordon ve sedef kadran tasarımıyla günlük ve özel gün kombinlerine zarif dokunuş.',
  },
  {
    title: '65W GaN Hızlı Şarj Adaptörü (3 Port)',
    brand: 'VoltEdge',
    category: 'mobile-accessories',
    price: 39.99,
    discountPercentage: 20,
    stock: 45,
    rating: 4.9,
    description:
      'Çift USB-C PD ve bir USB-A çıkışı ile dizüstü bilgisayar, tablet ve telefonu aynı anda güvenle şarj eder.',
  },
  {
    title: 'Saten Kuşaklı Midi Elbise',
    brand: 'Atelier Moda',
    category: 'womens-dresses',
    price: 78.0,
    discountPercentage: 15,
    stock: 3,
    rating: 4.5,
    description:
      'Akışkan dokusu, bele oturan kuşak detayı ve nefes alan kumaşıyla gün boyu şıklık sağlar.',
  },
  {
    title: 'Akıllı Tartı & Vücut Analiz Cihazı',
    brand: 'VitalMetrics',
    category: 'sports-accessories',
    price: 49.9,
    discountPercentage: 8,
    stock: 21,
    rating: 4.4,
    description:
      'BIA sensör teknolojisi ile 13 farklı vücut verisini ölçer ve mobil uygulama ile senkronize çalışır.',
  },
]

export async function seedSampleProducts(count = 20) {
  assertSupabaseConfigured()
  const batchTag = Date.now().toString(36)
  const targetCount = Math.max(1, Number(count) || 20)

  const itemsToInsert = Array.from({ length: targetCount }, (_, index) => {
    const template =
      SAMPLE_PRODUCT_TEMPLATES[index % SAMPLE_PRODUCT_TEMPLATES.length]
    const cycle = Math.floor(index / SAMPLE_PRODUCT_TEMPLATES.length)
    const suffix = cycle > 0 ? ` Seri ${cycle + 1}` : ''
    const imageUrl = `https://picsum.photos/seed/somali-mall-${template.category}-${index + 1}-${batchTag}/600/600`

    return buildProductPayload({
      ...template,
      title: `${template.title}${suffix}`,
      thumbnail: imageUrl,
      images: [imageUrl],
    })
  })

  let { data, error } = await supabase
    .from('products')
    .insert(itemsToInsert)
    .select()

  if (error && (error.code === '23502' || /null value in column "id"/i.test(error.message))) {
    const startId = await getNextProductIdStart()
    const withIds = itemsToInsert.map((item, idx) => ({
      id: startId + idx,
      ...item,
    }))
    const retry = await supabase.from('products').insert(withIds).select()
    data = retry.data
    error = retry.error
  }

  if (error) {
    throw new Error(`Örnek ürünler eklenemedi: ${error.message}`)
  }

  invalidateProductsCache()
  return (data || []).map(normalizeSupabaseProduct)
}
