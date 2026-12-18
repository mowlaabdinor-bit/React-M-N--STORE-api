export const CLOTHING_SIZES = ['S', 'M', 'L', 'XL']
export const SHOE_SIZES = ['38', '39', '40', '41', '42', '43']

export const GROCERY_EGG_OPTIONS = [
  { value: "12'li Paket", label: "12'li Paket", multiplier: 1 },
  { value: "24'lü Paket", label: "24'lü Paket", multiplier: 2 },
  { value: "30'lu Paket", label: "30'lu Paket", multiplier: 2.5 },
]

export const GROCERY_LIQUID_OPTIONS = [
  { value: '1 L', label: '1 L', multiplier: 1 },
  { value: '2 L', label: '2 L', multiplier: 2 },
]

export const GROCERY_KG_OPTIONS = [
  { value: '1 kg', label: '1 kg', multiplier: 1 },
  { value: '2 kg', label: '2 kg', multiplier: 2 },
  { value: '3 kg', label: '3 kg', multiplier: 3 },
]

export const GROCERY_PACKAGE_OPTIONS = [
  { value: '1 Paket', label: '1 Paket', multiplier: 1 },
  { value: '2 Paket', label: '2 Paket', multiplier: 2 },
  { value: '3 Paket', label: '3 Paket', multiplier: 3 },
]

const CLOTHING_CATEGORIES = new Set([
  'mens-shirts',
  'womens-dresses',
  'tops',
  'womens-tops',
  'clothing',
  'apparel',
  'shirts',
  'dresses',
  't-shirts',
  'jackets',
  'hoodies',
])

const SHOE_CATEGORIES = new Set([
  'mens-shoes',
  'womens-shoes',
  'shoes',
  'sneakers',
  'footwear',
])

const GROCERY_CATEGORIES = new Set([
  'groceries',
  'grocery',
  'food',
  'market',
])

function hasStandaloneWord(text, word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|[\\s,./()\\-_])${escaped}(?:$|[\\s,./()\\-_])`, 'i')
  return re.test(text)
}

export function isGroceryCategory(category) {
  const normalized = String(category ?? '').trim().toLowerCase()
  return (
    GROCERY_CATEGORIES.has(normalized) ||
    normalized.includes('grocer') ||
    normalized.includes('food') ||
    normalized.includes('market')
  )
}

export function getGrocerySubType(title) {
  const text = String(title ?? '').trim().toLowerCase()

  // 1. Yumurta
  if (
    hasStandaloneWord(text, 'egg') ||
    hasStandaloneWord(text, 'eggs') ||
    text.includes('yumurta')
  ) {
    return 'eggs'
  }

  // 2. Sıvılar (milk, juice, oil, water, süt, yağ, su vb.)
  if (
    hasStandaloneWord(text, 'su') ||
    text.includes('milk') ||
    text.includes('juice') ||
    text.includes('oil') ||
    text.includes('water') ||
    text.includes('süt') ||
    text.includes('yağ') ||
    text.includes('ayran') ||
    text.includes('kefir') ||
    text.includes('soda') ||
    text.includes('cola') ||
    text.includes('lemonade') ||
    text.includes('beverage')
  ) {
    return 'liquid'
  }

  // 3. Meyve, sebze, et, balık (1 kg, 2 kg, 3 kg)
  const kgKeywords = [
    'apple',
    'meat',
    'fish',
    'beef',
    'chicken',
    'papaya',
    'babaya',
    'strawberry',
    'potato',
    'tomato',
    'onion',
    'cucumber',
    'pepper',
    'banana',
    'orange',
    'lemon',
    'kiwi',
    'grape',
    'mango',
    'watermelon',
    'melon',
    'peach',
    'pear',
    'plum',
    'cherry',
    'avocado',
    'steak',
    'lamb',
    'mutton',
    'turkey',
    'salmon',
    'tuna',
    'shrimp',
    'seafood',
    'carrot',
    'broccoli',
    'spinach',
    'garlic',
    'ginger',
    'elma',
    'balık',
    'balik',
    'tavuk',
    'dana',
    'kuzu',
    'meyve',
    'sebze',
    'patates',
    'domates',
    'soğan',
    'salatalık',
    'biber',
    'muz',
    'çilek',
    'portakal',
    'karpuz',
    'üzüm',
  ]

  if (
    hasStandaloneWord(text, 'et') ||
    kgKeywords.some((kw) => text.includes(kw))
  ) {
    return 'kg'
  }

  // 4. Diğer market/gıda ürünleri (bal, kahve, şeker vb.)
  return 'package'
}

export function getGroceryStockInfo(category, title = '') {
  if (!isGroceryCategory(category)) {
    return {
      isGrocery: false,
      stockUnit: 'adet',
      stockLabel: 'Stok Adedi *',
    }
  }

  const subType = getGrocerySubType(title)
  if (subType === 'kg') {
    return {
      isGrocery: true,
      stockUnit: 'kg',
      stockLabel: 'Stok (kg) *',
    }
  }
  if (subType === 'liquid') {
    return {
      isGrocery: true,
      stockUnit: 'L',
      stockLabel: 'Stok (L) *',
    }
  }
  return {
    isGrocery: true,
    stockUnit: 'Paket',
    stockLabel: 'Stok (Paket) *',
  }
}

/**
 * Returns variant configuration for a product category and title.
 */
export function getCategoryVariantConfig(category, title = '') {
  const normalized = String(category ?? '').trim().toLowerCase()

  if (
    CLOTHING_CATEGORIES.has(normalized) ||
    normalized.includes('shirt') ||
    normalized.includes('dress') ||
    normalized === 'tops' ||
    normalized.includes('cloth')
  ) {
    return {
      type: 'size',
      label: 'Beden',
      stockUnit: 'adet',
      defaultValue: 'M',
      options: CLOTHING_SIZES.map((size) => ({
        value: size,
        label: size,
        multiplier: 1,
      })),
    }
  }

  if (
    SHOE_CATEGORIES.has(normalized) ||
    normalized.includes('shoe') ||
    normalized.includes('sneaker') ||
    normalized.includes('boot')
  ) {
    return {
      type: 'shoe',
      label: 'Numara',
      stockUnit: 'adet',
      defaultValue: '40',
      options: SHOE_SIZES.map((num) => ({
        value: num,
        label: num,
        multiplier: 1,
      })),
    }
  }

  if (isGroceryCategory(normalized)) {
    const subType = getGrocerySubType(title)

    if (subType === 'eggs') {
      return {
        type: 'grocery',
        subType: 'eggs',
        label: 'Paket',
        stockUnit: 'Paket',
        defaultValue: GROCERY_EGG_OPTIONS[0].value,
        options: GROCERY_EGG_OPTIONS,
      }
    }

    if (subType === 'liquid') {
      return {
        type: 'grocery',
        subType: 'liquid',
        label: 'Hacim',
        stockUnit: 'L',
        defaultValue: GROCERY_LIQUID_OPTIONS[0].value,
        options: GROCERY_LIQUID_OPTIONS,
      }
    }

    if (subType === 'kg') {
      return {
        type: 'grocery',
        subType: 'kg',
        label: 'Ağırlık',
        stockUnit: 'kg',
        defaultValue: GROCERY_KG_OPTIONS[0].value,
        options: GROCERY_KG_OPTIONS,
      }
    }

    return {
      type: 'grocery',
      subType: 'package',
      label: 'Paket',
      stockUnit: 'Paket',
      defaultValue: GROCERY_PACKAGE_OPTIONS[0].value,
      options: GROCERY_PACKAGE_OPTIONS,
    }
  }

  return {
    type: 'unit',
    label: 'Birim',
    stockUnit: 'adet',
    defaultValue: 'Adet',
    options: [{ value: 'Adet', label: 'Standart (Adet)', multiplier: 1 }],
  }
}

/**
 * Resolves the unit price and variant metadata for a selected variant value.
 */
export function resolveVariantSelection(product, selectedValue) {
  const config = getCategoryVariantConfig(product?.category, product?.title)
  const chosenValue = selectedValue || config.defaultValue
  const matchedOption =
    config.options.find((opt) => opt.value === chosenValue) || config.options[0]

  const basePrice = Number(product?.basePrice ?? product?.price ?? 0)
  const multiplier = Number(matchedOption?.multiplier ?? 1)
  const unitPrice = Number((basePrice * multiplier).toFixed(2))

  return {
    type: config.type,
    subType: config.subType,
    stockUnit: config.stockUnit,
    variantLabel: config.label,
    variant: matchedOption?.value ?? config.defaultValue,
    multiplier,
    basePrice,
    unitPrice,
  }
}

export function buildCartKey(productId, variant) {
  const suffix = variant ? String(variant).trim() : 'default'
  return `${productId}::${suffix}`
}
