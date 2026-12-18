import { memo } from 'react'
import ProductCard from './ProductCard'

function ProductList({
  products,
  gridClassName = 'grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5',
}) {
  if (products.length === 0) {
    return <p className="py-10 text-center text-gray-500">Ürün bulunamadı.</p>
  }

  return (
    <div className={gridClassName}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  )
}

export default memo(ProductList)