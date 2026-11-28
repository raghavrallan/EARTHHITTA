'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import BotanicalImage from './BotanicalImage';
import { Product, ProductVariant } from '@/data/apothecary';

export interface CartItem {
  product: Product;
  variant: ProductVariant;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  customerName: string;
  email: string;
  address: string;
  paymentMethod: 'Card' | 'Cash on Delivery';
  subtotal: number;
  complimentarySample: boolean;
  items: {
    productId: string;
    name: string;
    variantLabel: string;
    price: number;
    quantity: number;
  }[];
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (variantId: string, delta: number) => void;
  onRemoveItem: (variantId: string) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: OrderRecord) => void;
  onBrowseFormulations: () => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderPlaced,
  onBrowseFormulations,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Card' | 'Cash on Delivery'>('Card');
  const [lastOrder, setLastOrder] = useState<OrderRecord | null>(null);

  const subtotal = items.reduce(
    (sum, item) => sum + item.variant.price * item.quantity,
    0
  );
  const sampleThreshold = 75;
  const remainingForSample = Math.max(0, sampleThreshold - subtotal);
  const sampleProgress = Math.min(100, Math.round((subtotal / sampleThreshold) * 100));

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const handleClose = () => {
    if (step === 'confirmed') {
      setStep('bag');
    }
    onClose();
  };

  const handlePlaceOrder = (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    const orderNumber = `EH-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: OrderRecord = {
      id: orderNumber,
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      customerName: customerName.trim(),
      email: email.trim(),
      address: `${address.trim()}, ${postalCode.trim()}`,
      paymentMethod,
      subtotal,
      complimentarySample: subtotal >= sampleThreshold,
      items: items.map((item) => ({
        productId: item.product.id,
        name: item.product.name,
        variantLabel: item.variant.label,
        price: item.variant.price,
        quantity: item.quantity,
      })),
    };

    onOrderPlaced(newOrder);
    onClearCart();
    setLastOrder(newOrder);
    setStep('confirmed');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[440px] max-w-[95vw] bg-surface text-on-surface shadow-2xl flex flex-col justify-between"
            aria-label="Shopping Bag"
          >
            {/* Header */}
            <div className="px-6 py-5 bg-surface-container-low border-b border-primary/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {step === 'checkout' && (
                  <button
                    type="button"
                    aria-label="Back to bag"
                    onClick={() => setStep('bag')}
                    className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div>
                  <h2 className="font-display text-[22px] leading-[28px] text-primary">
                    {step === 'bag'
                      ? 'Your Apothecary Bag'
                      : step === 'checkout'
                        ? 'Dispatch Details'
                        : 'Ritual Confirmed'}
                  </h2>
                  {step === 'bag' && (
                    <p className="text-[11px] uppercase tracking-[0.08em] text-on-surface-variant tabular-nums">
                      {items.reduce((acc, i) => acc + i.quantity, 0)} Vessels Selected
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close bag"
                onClick={handleClose}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {step === 'bag' && (
                <>
                  {/* Complimentary Sample Threshold Bar */}
                  <div className="p-4 rounded-lg bg-surface-container-low border border-primary/10 mb-5">
                    <div className="flex items-center justify-between text-xs text-primary font-medium mb-2">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-secondary" />
                        {remainingForSample === 0
                          ? 'Complimentary ritual sample unlocked'
                          : `Add $${remainingForSample} more for a complimentary ritual sample`}
                      </span>
                      <span className="tabular-nums text-[11px] text-secondary font-semibold">
                        {sampleProgress}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${sampleProgress}%` }}
                      />
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <div className="py-16 text-center flex flex-col items-center gap-4">
                      <div className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-secondary">
                        <ShoppingBag className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="font-display text-xl text-primary">
                          Your bag is currently empty
                        </p>
                        <p className="text-xs text-on-surface-variant mt-1 max-w-xs mx-auto">
                          Explore our 40-unit small-batch formulations crafted in Kerala and the Himalayas.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          onBrowseFormulations();
                        }}
                        className="mt-2 px-6 py-2.5 bg-primary-container text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary transition-colors cursor-pointer"
                      >
                        Browse Formulations
                      </button>
                    </div>
                  ) : (
                    <ul className="flex flex-col divide-y divide-primary/10">
                      {items.map((item) => (
                        <li
                          key={item.variant.id}
                          className="py-4 flex gap-4 items-start"
                        >
                          <div className="relative w-20 h-24 rounded-lg overflow-hidden bg-surface-container shrink-0">
                            <BotanicalImage
                              src={item.product.imageUrl}
                              alt={item.product.name}
                              className="object-cover"
                              sizes="80px"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-display text-base text-primary leading-snug">
                                  {item.product.name}
                                </h3>
                                <p className="text-[11px] text-on-surface-variant mt-0.5">
                                  {item.variant.label}
                                </p>
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove ${item.product.name}`}
                                onClick={() => onRemoveItem(item.variant.id)}
                                className="text-on-surface-variant hover:text-error transition-colors p-1 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center justify-between mt-3">
                              <div className="inline-flex items-center border border-primary/15 rounded-sm bg-surface-container-low">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() =>
                                    onUpdateQuantity(item.variant.id, -1)
                                  }
                                  className="w-7 h-7 flex items-center justify-center text-primary hover:bg-surface-container transition-colors cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-8 text-center text-xs font-semibold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() =>
                                    onUpdateQuantity(item.variant.id, 1)
                                  }
                                  className="w-7 h-7 flex items-center justify-center text-primary hover:bg-surface-container transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <span className="text-sm font-bold text-primary tabular-nums">
                                ${item.variant.price * item.quantity}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {step === 'checkout' && (
                <form
                  id="earthhitta-checkout-form"
                  onSubmit={handlePlaceOrder}
                  className="flex flex-col gap-4"
                >
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ananya Deshmukh"
                      className="w-full px-3.5 py-2.5 rounded-sm bg-surface-container-low border border-primary/15 text-sm text-on-surface focus:outline-2 focus:outline-primary"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-1.5">
                        Email
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 rounded-sm bg-surface-container-low border border-primary/15 text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-1.5">
                        Phone
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 415 555 0142"
                        className="w-full px-3.5 py-2.5 rounded-sm bg-surface-container-low border border-primary/15 text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-1.5">
                      Delivery Address
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="142 Botanical Lane, Apt 4B"
                      className="w-full px-3.5 py-2.5 rounded-sm bg-surface-container-low border border-primary/15 text-sm text-on-surface focus:outline-2 focus:outline-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-1.5">
                      Postal Code &amp; City
                    </label>
                    <input
                      type="text"
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="94107 San Francisco"
                      className="w-full px-3.5 py-2.5 rounded-sm bg-surface-container-low border border-primary/15 text-sm text-on-surface focus:outline-2 focus:outline-primary"
                    />
                  </div>

                  <div className="pt-2">
                    <span className="block text-[11px] uppercase tracking-[0.08em] text-primary font-semibold mb-2">
                      Payment Method
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['Card', 'Cash on Delivery'] as const).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPaymentMethod(method)}
                          className={`py-2.5 px-3 rounded-sm text-xs font-semibold border transition-colors cursor-pointer ${
                            paymentMethod === method
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-low text-on-surface border-primary/15 hover:border-primary/40'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2 p-4 rounded-lg bg-surface-container-low border border-primary/10 text-xs flex flex-col gap-1.5">
                    <div className="flex justify-between text-on-surface-variant">
                      <span>Formulations Subtotal</span>
                      <span className="tabular-nums">${subtotal}</span>
                    </div>
                    <div className="flex justify-between text-on-surface-variant">
                      <span>Plastic-Free Apothecary Dispatch</span>
                      <span>Complimentary</span>
                    </div>
                    {subtotal >= sampleThreshold && (
                      <div className="flex justify-between text-secondary font-medium">
                        <span>Complimentary Ritual Sample</span>
                        <span>Included</span>
                      </div>
                    )}
                    <div className="flex justify-between text-primary font-bold text-sm pt-2 border-t border-primary/10">
                      <span>Total Due</span>
                      <span className="tabular-nums">${subtotal}</span>
                    </div>
                  </div>
                </form>
              )}

              {step === 'confirmed' && lastOrder && (
                <div className="py-6 flex flex-col gap-5">
                  <div className="flex items-center gap-3 text-primary">
                    <CheckCircle2 className="w-8 h-8 text-secondary shrink-0" />
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.1em] text-secondary font-semibold">
                        Order #{lastOrder.id} Confirmed
                      </p>
                      <h3 className="font-display text-2xl text-primary">
                        Preparing Your Micro-Batch
                      </h3>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Thank you, {lastOrder.customerName}. Your hand-numbered vessels are being sealed in beeswax and honeycomb wrap at our Kerala dispensary.
                  </p>

                  <div className="p-4 rounded-xl bg-surface-container-low border border-primary/10 flex flex-col gap-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-on-surface-variant">Dispatch To</span>
                      <span className="text-primary font-medium text-right">
                        {lastOrder.address}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-on-surface-variant">Settlement</span>
                      <span className="text-primary font-medium">
                        {lastOrder.paymentMethod}
                      </span>
                    </div>
                    <div className="border-t border-primary/10 pt-2.5 flex flex-col gap-1.5">
                      {lastOrder.items.map((item) => (
                        <div
                          key={`${item.productId}-${item.variantLabel}`}
                          className="flex justify-between text-xs text-on-surface"
                        >
                          <span>
                            {item.quantity} × {item.name} ({item.variantLabel})
                          </span>
                          <span className="tabular-nums font-medium">
                            ${item.price * item.quantity}
                          </span>
                        </div>
                      ))}
                      {lastOrder.complimentarySample && (
                        <div className="flex justify-between text-xs text-secondary font-medium">
                          <span>1 × Seasonal Saffron &amp; Tulsi Ritual Sample</span>
                          <span>Complimentary</span>
                        </div>
                      )}
                    </div>
                    <div className="border-t border-primary/10 pt-2.5 flex justify-between text-sm font-bold text-primary">
                      <span>Total</span>
                      <span className="tabular-nums">${lastOrder.subtotal}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full py-3 bg-primary text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary-container transition-colors cursor-pointer"
                  >
                    Return to Apothecary
                  </button>
                </div>
              )}
            </div>

            {/* Footer CTA */}
            {items.length > 0 && step !== 'confirmed' && (
              <div className="px-6 py-5 bg-surface-container-low border-t border-primary/10 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-[0.08em] text-on-surface-variant font-semibold">
                    Subtotal
                  </span>
                  <span className="font-display text-2xl text-primary font-medium tabular-nums">
                    ${subtotal}
                  </span>
                </div>

                {step === 'bag' ? (
                  <button
                    type="button"
                    onClick={() => setStep('checkout')}
                    className="w-full py-3.5 bg-primary-container text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary transition-colors shadow-sm cursor-pointer"
                  >
                    Proceed to Dispatch
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="earthhitta-checkout-form"
                    className="w-full py-3.5 bg-primary text-on-primary text-xs font-semibold uppercase tracking-[0.08em] rounded-sm hover:bg-primary-container transition-colors shadow-sm cursor-pointer"
                  >
                    Confirm Ritual Order · ${subtotal}
                  </button>
                )}
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

interface AccountDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  wishlistProducts: Product[];
  orders: OrderRecord[];
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
}

export function AccountDrawer({
  isOpen,
  onClose,
  wishlistProducts,
  orders,
  onSelectProduct,
  onToggleWishlist,
  onQuickAdd,
}: AccountDrawerProps) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[420px] max-w-[95vw] bg-surface text-on-surface shadow-2xl flex flex-col"
            aria-label="Ritualist Profile"
          >
            <div className="px-6 py-5 bg-surface-container-low border-b border-primary/10 flex items-center justify-between">
              <div>
                <h2 className="font-display text-[22px] leading-[28px] text-primary">
                  Ritualist Sanctuary
                </h2>
                <p className="text-[11px] uppercase tracking-[0.08em] text-secondary font-medium">
                  Saved Formulations &amp; Orders
                </p>
              </div>
              <button
                type="button"
                aria-label="Close account drawer"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-8">
              {/* Saved Rituals */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-tertiary-container" />
                    Saved Rituals ({wishlistProducts.length})
                  </h3>
                </div>

                {wishlistProducts.length === 0 ? (
                  <p className="text-xs text-on-surface-variant bg-surface-container-low p-4 rounded-lg border border-primary/10">
                    Tap the heart icon inside any formulation note to keep your daily Ayurvedic rituals close.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {wishlistProducts.map((product) => (
                      <div
                        key={product.id}
                        className="p-3 rounded-lg bg-surface-container-low border border-primary/10 flex items-center gap-3"
                      >
                        <div className="relative w-14 h-14 rounded overflow-hidden shrink-0">
                          <BotanicalImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="object-cover"
                            sizes="56px"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectProduct(product);
                            }}
                            className="font-display text-base text-primary hover:text-tertiary-container truncate block text-left cursor-pointer"
                          >
                            {product.name}
                          </button>
                          <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                            ${product.price}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickAdd(product)}
                            className="px-3 py-1.5 bg-primary-container text-on-primary text-[11px] uppercase tracking-[0.06em] font-semibold rounded-sm hover:bg-primary transition-colors cursor-pointer"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${product.name} from saved rituals`}
                            onClick={() => onToggleWishlist(product.id)}
                            className="p-1.5 text-on-surface-variant hover:text-error transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Order History */}
              <section>
                <h3 className="text-xs uppercase tracking-[0.08em] text-primary font-semibold flex items-center gap-1.5 mb-3">
                  <Package className="w-3.5 h-3.5 text-secondary" />
                  Dispatched Orders ({orders.length})
                </h3>

                {orders.length === 0 ? (
                  <p className="text-xs text-on-surface-variant bg-surface-container-low p-4 rounded-lg border border-primary/10">
                    Your confirmed micro-batch orders will appear here after checkout.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="p-4 rounded-lg bg-surface-container-low border border-primary/10 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-primary">
                            Order #{order.id}
                          </span>
                          <span className="text-on-surface-variant">
                            {order.createdAt}
                          </span>
                        </div>
                        <div className="text-xs text-on-surface-variant flex flex-col gap-1">
                          {order.items.map((item) => (
                            <span key={`${item.productId}-${item.variantLabel}`}>
                              {item.quantity} × {item.name}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-primary/10 text-xs font-semibold text-primary">
                          <span>{order.paymentMethod}</span>
                          <span className="tabular-nums">${order.subtotal}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
