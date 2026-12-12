export function getDiscountInfo(price, discountPercentage) {
  const rate =
    typeof discountPercentage === 'number' &&
    discountPercentage >= 15 &&
    discountPercentage < 100
      ? Math.round(discountPercentage)
      : 0

  if (rate <= 0) {
    return { hasDiscount: false, discountRate: 0, originalPrice: null }
  }

  return {
    hasDiscount: true,
    discountRate: rate,
    originalPrice: price / (1 - discountPercentage / 100),
  }
}
