// Application-level router wiring. The Router component picks between
// BrowserRouter (regular web) and HashRouter (Telegram WebApp) and renders the
// full route tree.
import React, { Suspense, lazy } from 'react'
import { BrowserRouter, HashRouter, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import AppShell from '../app/AppShell.jsx'
import { isTelegramLaunch } from '../lib/telegram'
import NotFound from '../pages/NotFound.jsx'
import { analytics } from '../services/analytics'
import { PARTNER_ADMIN_ENABLED } from '../pages/admin/adminFeatures'
import { COURSE_ENABLED, COURSE_BASE_PATH } from '../config/course'

const Landing = lazy(() => import('../pages/Landing.jsx'))
const QrMenuAccess = lazy(() => import('../pages/QrMenuAccess.jsx'))
const Catalog = lazy(() => import('../pages/Catalog.jsx'))
const Menu = lazy(() => import('../pages/Menu.jsx'))
const ChainHub = lazy(() => import('../pages/ChainHub.jsx'))
const Search = lazy(() => import('../pages/Search.jsx'))
const PaySuccess = lazy(() => import('../pages/PaySuccess.jsx'))
const PaymentResult = lazy(() => import('../pages/PaymentResult.jsx'))
const Login = lazy(() => import('../pages/Login.tsx'))
const Subscribe = lazy(() => import('../pages/Subscribe.tsx'))
const SubscribeModalHost = lazy(() => import('../pages/Subscribe.tsx').then((module) => ({ default: module.SubscribeModalHost })))
const AuthHandoff = lazy(() => import('../pages/AuthHandoff.tsx'))
const Contact = lazy(() => import('../pages/Contact.jsx'))
const Legal = lazy(() => import('../pages/Legal.jsx'))
const Privacy = lazy(() => import('../pages/Privacy.jsx'))
const IOSLegalDocument = lazy(() => import('../pages/IOSLegalDocument.jsx'))
const LegalVersionRoute = lazy(() => import('../pages/LegalVersionRoute.jsx'))
const PrivacyVersionRoute = lazy(() => import('../pages/PrivacyVersionRoute.jsx'))
const AppAnalyticsConsent = lazy(() => import('../pages/AppAnalyticsConsent.jsx'))
const Tariffs = lazy(() => import('../pages/Tariffs.jsx'))
const Licenses = lazy(() => import('../pages/Licenses.jsx'))
const PartnerShell = lazy(() => import('../pages/partners/PartnerShell.jsx'))
const PartnersLogin = lazy(() => import('../pages/partners/Login.jsx'))
const PartnersDashboard = lazy(() => import('../pages/partners/Dashboard.jsx'))
const PartnersUploadMenu = lazy(() => import('../pages/partners/UploadMenu.jsx'))
const PartnersUploadPhotos = lazy(() => import('../pages/partners/UploadPhotos.jsx'))
const PartnersMenuPreview = lazy(() => import('../pages/partners/MenuPreview.jsx'))
const PartnersSeasonalMenu = lazy(() => import('../pages/partners/SeasonalMenuFlow.jsx'))
const AdminShell = lazy(() => import('../pages/admin/AdminShell.jsx'))
const AdminSectionLayout = lazy(() => import('../pages/admin/AdminSectionLayout.jsx'))
const AdminLogin = lazy(() => import('../pages/admin/AdminLogin.jsx'))
const AdminRestaurantManual = lazy(() => import('../pages/admin/AdminRestaurantList.jsx').then((module) => ({ default: module.AdminRestaurantManual })))
const AdminRestaurantAuto = lazy(() => import('../pages/admin/AdminRestaurantList.jsx').then((module) => ({ default: module.AdminRestaurantAuto })))
const AdminRestaurantPublication = lazy(() => import('../pages/admin/AdminRestaurantList.jsx').then((module) => ({ default: module.AdminRestaurantPublication })))
const AdminRestaurantOverview = lazy(() => import('../pages/admin/AdminRestaurantOverview.jsx'))
const AdminRestaurantPage = lazy(() => import('../pages/admin/AdminRestaurantOverview.jsx').then((module) => ({ default: module.AdminRestaurantPage })))
const AdminRestaurantCompleteness = lazy(() => import('../pages/admin/AdminRestaurantCompleteness.jsx'))
const AdminMenuHealthReport = lazy(() => import('../pages/admin/AdminMenuHealthReport.jsx'))
const AdminMenuCatalogAuditReport = lazy(() => import('../pages/admin/AdminMenuCatalogAuditReport.jsx'))
const AdminKbjuLeads = lazy(() => import('../pages/admin/AdminKbjuLeads.jsx'))
const AdminMenuRevisions = lazy(() => import('../pages/admin/MenuRevisionList.jsx'))
const AdminMenuRevisionDetail = lazy(() => import('../pages/admin/MenuRevisionDetail.jsx'))
const AdminProductMatches = lazy(() => import('../pages/admin/ProductDuplicates.jsx'))
const AdminKbjuFlags = lazy(() => import('../pages/admin/KbjuFlagReview.jsx'))
const AdminProductRetailers = lazy(() => import('../pages/admin/AdminProductSources.jsx').then((module) => ({ default: module.AdminProductRetailers })))
const AdminBarcodeSources = lazy(() => import('../pages/admin/AdminProductSources.jsx').then((module) => ({ default: module.AdminBarcodeSources })))
const AdminBarcodeCandidates = lazy(() => import('../pages/admin/BarcodeCandidateReview.jsx'))
const AdminProductAutoUpdate = lazy(() => import('../pages/admin/AdminProductAutoUpdate.jsx'))
const AdminProductCompleteness = lazy(() => import('../pages/admin/AdminProductCompleteness.jsx'))
const AdminRestaurantAttributeReviews = lazy(() => import('../pages/admin/AdminRestaurantAttributeReviews.jsx'))
const AdminGooglePlaceReviews = lazy(() => import('../pages/admin/AdminGooglePlaceReviews.jsx'))
const AdminGoogleCosts = lazy(() => import('../pages/admin/AdminGoogleCosts.jsx'))
const AccountLayout = lazy(() => import('../pages/account/Layout.tsx'))
const AccountOverview = lazy(() => import('../pages/account/Overview.tsx'))
const AccountSubscription = lazy(() => import('../pages/account/Subscription.tsx'))
const Feedback = lazy(() => import('../pages/Feedback.jsx'))
const HowItWorks = lazy(() => import('../pages/HowItWorks.jsx'))
const SuggestKbju = lazy(() => import('../pages/SuggestKbju.jsx'))
const SubscriptionHistoryPage = lazy(() => import('../pages/account/SubscriptionHistoryPage.tsx'))
const Favorites = lazy(() => import('../pages/account/Favorites.tsx'))
const AnyEatComingSoon = lazy(() => import('../pages/account/AnyEatComingSoon.tsx'))
const PaymentMethods = lazy(() => import('../pages/account/PaymentMethods.tsx'))
const EmailSubscriptionCheckout = lazy(() => import('../pages/EmailSubscriptionCheckout.jsx'))
const EmailSubscriptionDone = lazy(() => import('../pages/EmailSubscriptionDone.jsx'))
const PromoLink = lazy(() => import('../pages/PromoLink.tsx'))
const UnsubscribeLink = lazy(() => import('../pages/UnsubscribeLink.tsx'))
// Курс «Тело по фактам»: страницы за флагом COURSE_ENABLED (src/config/course.js), noindex, вне sitemap.
const CoursePage = lazy(() => import('../pages/course/CoursePage.jsx'))
const CourseFree = lazy(() => import('../pages/course/CourseFree.jsx'))
const CourseLearn = lazy(() => import('../pages/course/CourseLearn.jsx'))
const CourseLesson = lazy(() => import('../pages/course/CourseLesson.jsx'))

// Defines the route tree shared between BrowserRouter and HashRouter. Keeping
// this as a separate component makes it easier to unit test in isolation.
function AppRoutes({ onReady }) {
  const location = useLocation()
  // Окно «Вход и подписка» открывается поверх страницы. Кнопка ведёт на /subscribe с backgroundLocation; пока идёт возврат
  // на адрес исходной страницы, под окном рисуется она же, чтобы страница не мигала.
  const backgroundLocation = location.state?.backgroundLocation
  const redirectingFromSubscribe = Boolean(backgroundLocation) && location.pathname === '/subscribe'
  const showSubscribeModal = Boolean(location.state?.subscribeModal)
  return (
    <Suspense fallback={null}>
      {redirectingFromSubscribe && (
        <Navigate
          replace
          to={{ pathname: backgroundLocation.pathname, search: backgroundLocation.search, hash: backgroundLocation.hash }}
          state={{ subscribeModal: { returnTo: location.state?.returnTo || null } }}
        />
      )}
      {showSubscribeModal && <SubscribeModalHost />}
      <Routes location={backgroundLocation || location}>
        <Route path="subscription/checkout" element={<EmailSubscriptionCheckout />} />
        <Route path="pay/done" element={<EmailSubscriptionDone />} />
        <Route
          path="legal/ios/privacy"
          element={<IOSLegalDocument><Privacy /></IOSLegalDocument>}
        />
        {/* Персональная ссылка из письма: применить промокод без входа */}
        <Route path="promo/:token" element={<PromoLink />} />
        {/* Персональная ссылка отписки от рекламных писем */}
        <Route path="unsubscribe/:token" element={<UnsubscribeLink />} />

        {/* Передача входа из приложения: вне AppShell, чтобы до обмена кода не срабатывали проверки входа и аналитика */}
        <Route path="auth/handoff" element={<AuthHandoff />} />

        <Route path="/" element={<AppShell />}>
          {/* Публичные страницы */}
          <Route index element={<Landing />} />
          <Route path="login" element={<Login />} />
          <Route path="subscribe" element={<Subscribe />} />
          <Route path="legal" element={<Legal />} />
          <Route path="legal/versions/:date" element={<LegalVersionRoute />} />
          <Route path="legal/app-analytics-consent" element={<AppAnalyticsConsent />} />
          <Route path="tariffs" element={<Tariffs />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="privacy/versions/:date" element={<PrivacyVersionRoute />} />
          <Route path="licenses" element={<Licenses />} />
          <Route path="support" element={<Contact />} />
          <Route path="contact" element={<Navigate to="/support" replace />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="suggest-kbju" element={<SuggestKbju />} />
          {COURSE_ENABLED && (
            <>
              <Route path="telo-po-faktam" element={<CoursePage />} />
              <Route path="telo-po-faktam/free" element={<CourseFree />} />
              <Route path="telo-po-faktam/learn" element={<CourseLearn />} />
              <Route path="telo-po-faktam/learn/:lessonId" element={<CourseLesson />} />
              {/* Первый адрес курса был /course: старые ссылки ведут на новые */}
              <Route path="course/*" element={<LegacyCourseRedirect />} />
            </>
          )}
          {import.meta.env.DEV && <Route path="anyeat-account-preview" element={<AnyEatComingSoon />} />}
          <Route path="account" element={<AccountLayout />}>
            <Route index element={<AccountOverview />} />
            <Route path="profile" element={<AccountOverview />} />
            <Route path="subscription" element={<AccountSubscription />} />
            <Route path="subscription/history" element={<SubscriptionHistoryPage />} />
            <Route path="payment-methods/*" element={<PaymentMethods />} />
            <Route path="favorites" element={<Favorites />} />
            {/* Раздел «Друзья» удалён; старые ссылки ведут в аккаунт. */}
            <Route path="friends/*" element={<Navigate to="/account" replace />} />
            <Route path="goals" element={<AnyEatComingSoon />} />
            <Route path="statistics" element={<AnyEatComingSoon />} />
          </Route>

          {/* Основной контент */}
          <Route path="catalog" element={<Catalog />} />
          <Route path="catalog/:city" element={<Catalog />} />
          <Route path="restaurants" element={<Catalog />} />
          <Route path="search" element={<Search />} />
          <Route path="restaurants/:slug" element={<ChainHub />} />
          <Route path="restaurants/:slug/menu" element={<Menu />} />
          <Route path="qr/:token" element={<QrMenuAccess />} />
          <Route path="r/:slug" element={<ShortRestaurantRedirect />} />
          <Route path="r/:slug/menu" element={<ShortMenuRedirect />} />
          <Route path="pay/success" element={<PaySuccess />} />
          <Route path="pay/result" element={<PaymentResult />} />
          <Route path="payments/result" element={<PaymentResult />} />

          {/* AppShell зона с табами */}
          <Route path="app" element={<Outlet />}>
            <Route index element={<Catalog />} />
            <Route path="catalog" element={<Catalog />} />
            <Route path="search" element={<Search />} />
            <Route path="favorites" element={<div>TODO: Favorites</div>} />
            <Route path="profile" element={<div>TODO: Profile</div>} />
            {/* Только полный путь: внутри `*` относительный адрес в react-router 7 дописывается к неизвестному пути и зацикливает редирект. */}
            <Route path="*" element={<Navigate to="/app/catalog" replace />} />
          </Route>

          {/* Легаси-ссылки */}
          <Route path="restaurant/:slug" element={<LegacyRestaurantRedirect />} />
          <Route path="restaurant/:slug/menu" element={<LegacyMenuRedirect />} />

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Restaurant self-serve portal — deliberately outside AppShell, own layout/auth. */}
        <Route path="partners" element={<PartnerShell />}>
          <Route index element={<Navigate to="/partners/dashboard" replace />} />
          <Route path="login" element={<PartnersLogin />} />
          <Route path="dashboard" element={<PartnersDashboard />} />
          <Route path="upload" element={<PartnersUploadMenu />} />
          <Route path="photos" element={<PartnersUploadPhotos />} />
          <Route path="menu-preview/:draftId" element={<PartnersMenuPreview />} />
          <Route path="seasonal/:menuId" element={<PartnersSeasonalMenu />} />
          <Route path="*" element={<Navigate to="/partners/dashboard" replace />} />
        </Route>

        <Route path="admin" element={<AdminShell />}>
          <Route index element={<Navigate to="/admin/restaurants/all" replace />} />
          <Route path="login" element={<AdminLogin />} />

          <Route path="restaurants" element={<AdminSectionLayout section="restaurants" />}>
            <Route index element={<Navigate to="/admin/restaurants/all" replace />} />
            <Route path="all">
              <Route index element={<AdminRestaurantOverview />} />
              <Route path=":slug" element={<AdminRestaurantPage />} />
              <Route path=":slug/catalog-audit/:auditId" element={<AdminMenuCatalogAuditReport />} />
            </Route>
            <Route path="collection" element={<AdminKbjuLeads />} />
            <Route path="freshness">
              <Route index element={<Navigate to="/admin/restaurants/freshness/manual" replace />} />
              <Route path="manual" element={<AdminRestaurantManual />} />
              <Route path="auto" element={<AdminRestaurantAuto />} />
            </Route>
            <Route path="quality">
              <Route index element={<Navigate to="/admin/restaurants/quality/completeness" replace />} />
              <Route path="completeness" element={<AdminRestaurantCompleteness />} />
              <Route path="accuracy">
                <Route index element={<Navigate to="/admin/restaurants/quality/accuracy/kbju" replace />} />
                <Route path="kbju" element={<AdminKbjuFlags kind="restaurant-items" />} />
                <Route path="attributes" element={<AdminRestaurantAttributeReviews />} />
                <Route path="google-places" element={<AdminGooglePlaceReviews />} />
              </Route>
            </Route>
            <Route path="publication">
              <Route index element={<AdminRestaurantPublication />} />
              <Route path="health/:publicId" element={<AdminMenuHealthReport />} />
            </Route>
            <Route path="health/:publicId" element={<LegacyAdminHealthRedirect />} />
            <Route path="*" element={<Navigate to="/admin/restaurants/all" replace />} />
          </Route>

          <Route path="products" element={<AdminSectionLayout section="products" />}>
            <Route index element={<Navigate to="/admin/products/collection/retailers" replace />} />
            <Route path="collection">
              <Route index element={<Navigate to="/admin/products/collection/retailers" replace />} />
              <Route path="retailers" element={<AdminProductRetailers />} />
              <Route path="barcodes" element={<AdminBarcodeSources />} />
            </Route>
            <Route path="freshness">
              <Route index element={<Navigate to="/admin/products/freshness/duplicates" replace />} />
              <Route path="auto" element={<AdminProductAutoUpdate />} />
              <Route path="duplicates" element={<AdminProductMatches />} />
              <Route path="barcodes" element={<AdminBarcodeCandidates />} />
            </Route>
            <Route path="quality">
              <Route index element={<Navigate to="/admin/products/quality/completeness" replace />} />
              <Route path="completeness" element={<AdminProductCompleteness />} />
              <Route path="accuracy">
                <Route index element={<Navigate to="/admin/products/quality/accuracy/kbju" replace />} />
                <Route path="kbju" element={<AdminKbjuFlags kind="products" />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/admin/products/collection/retailers" replace />} />
          </Route>

          <Route path="costs" element={<AdminSectionLayout section="costs" />}>
            <Route index element={<Navigate to="/admin/costs/google" replace />} />
            <Route path="google" element={<AdminGoogleCosts />} />
            <Route path="*" element={<Navigate to="/admin/costs/google" replace />} />
          </Route>

          <Route path="outreach" element={<Navigate to="/admin/restaurants/collection" replace />} />
          <Route path="kbju-leads" element={<Navigate to="/admin/restaurants/collection" replace />} />
          {PARTNER_ADMIN_ENABLED && <Route path="menu-revisions" element={<AdminMenuRevisions />} />}
          {PARTNER_ADMIN_ENABLED && <Route path="menu-revisions/:revisionId" element={<AdminMenuRevisionDetail />} />}
          <Route path="product-matches" element={<Navigate to="/admin/products/freshness/duplicates" replace />} />
          <Route path="kbju-flags" element={<Navigate to="/admin/restaurants/quality/accuracy/kbju" replace />} />
          <Route path="restaurant-reviews" element={<Navigate to="/admin/restaurants/quality/accuracy/attributes" replace />} />
          <Route path="google-place-reviews" element={<Navigate to="/admin/restaurants/quality/accuracy/google-places" replace />} />
          <Route path="google-costs" element={<Navigate to="/admin/costs/google" replace />} />
          <Route path="*" element={<Navigate to="/admin/restaurants/all" replace />} />
        </Route>
      </Routes>
      <AppReadySignal onReady={onReady} />
    </Suspense>
  )
}

// Chooses the router implementation based on the environment and mounts the
// AppRoutes component.
export default function Router({ children, onReady, onRouteStart }) {
  const inTelegram = isTelegramLaunch()
  if (!inTelegram && typeof window !== 'undefined' && window.location.pathname === '/') {
    const redirectPath = window.sessionStorage.getItem('redirectPath')
    if (redirectPath && redirectPath.startsWith('/') && redirectPath !== '/') {
      window.sessionStorage.removeItem('redirectPath')
      window.history.replaceState(null, '', redirectPath)
    }
  }
  if (!inTelegram && typeof window !== 'undefined' && window.location.pathname === '/' && window.location.hash.startsWith('#/')) {
    const legacyPath = window.location.hash.slice(1)
    if (legacyPath.startsWith('/')) {
      window.history.replaceState(null, '', legacyPath)
    }
  }
  const RouterImpl = inTelegram ? HashRouter : BrowserRouter

  return (
    // useTransitions={false}: с переходами React старая страница держится, пока грузится код новой,
    // и заставка (RouteSplashController) появляется только после загрузки, а клик выглядит мёртвым.
    <RouterImpl useTransitions={false}>
      <RouteSplashController onRouteStart={onRouteStart} />
      <MetrikaRouteTracker />
      <AppRoutes onReady={onReady} />
      {children}
    </RouterImpl>
  )
}

// Окно «Вход и подписка» открывается поверх страницы через переход на /subscribe и обратно. Страница под окном
// та же, поэтому заставку на этих переходах (открытие, возврат на адрес страницы, закрытие) не показываем.
const isSubscribeModalState = (state) => Boolean(state?.subscribeModal || state?.backgroundLocation)

function RouteSplashController({ onRouteStart }) {
  const location = useLocation()
  const previousKeyRef = React.useRef(location.key)
  const previousStateRef = React.useRef(location.state)

  React.useEffect(() => {
    if (previousKeyRef.current === location.key) return
    const previousState = previousStateRef.current
    previousKeyRef.current = location.key
    previousStateRef.current = location.state
    if (isSubscribeModalState(location.state) || isSubscribeModalState(previousState)) return
    onRouteStart?.()
  }, [location.key, location.state, onRouteStart])

  return null
}

function MetrikaRouteTracker() {
  const location = useLocation()
  const isInitialRenderRef = React.useRef(true)

  React.useEffect(() => {
    if (!location.pathname.startsWith('/account')) return

    const section = location.pathname === '/account' || location.pathname === '/account/profile'
      ? 'overview'
      : location.pathname.split('/')[2] || 'overview'
    analytics.track('account_page_view', {
      section,
      path: location.pathname,
    })
  }, [location.pathname])

  React.useEffect(() => {
    if (isInitialRenderRef.current) {
      isInitialRenderRef.current = false
      return
    }

    const url = `${window.location.origin}${location.pathname}${location.search}${location.hash}`
    analytics.trackPageView(url)
  }, [location.pathname, location.search, location.hash])

  return null
}

function AppReadySignal({ onReady }) {
  const location = useLocation()

  React.useEffect(() => {
    onReady?.()
  }, [location.key, onReady])

  return null
}

function LegacyAdminHealthRedirect() {
  const { publicId = '' } = useParams()
  return <Navigate to={`/admin/restaurants/publication/health/${encodeURIComponent(publicId)}`} replace />
}

// Redirect short public links to the canonical restaurant URL.
function ShortRestaurantRedirect() {
  const { slug = '' } = useParams()
  return <Navigate to={`/restaurants/${slug}/menu/`} replace />
}

// Redirect short public menu links to the canonical menu URL.
function ShortMenuRedirect() {
  const { slug = '' } = useParams()
  return <Navigate to={`/restaurants/${slug}/menu/`} replace />
}

// Старые адреса курса /course, /course/free, /course/learn, /course/learn/:id ведут на /telo-po-faktam.
function LegacyCourseRedirect() {
  const { '*': rest = '' } = useParams()
  const location = useLocation()
  const suffix = rest ? `/${rest.replace(/\/+$/, '')}` : ''
  return <Navigate to={`${COURSE_BASE_PATH}${suffix}${location.search}${location.hash}`} replace />
}

// Redirect old `/restaurant/:slug` paths to the canonical structure.
function LegacyRestaurantRedirect() {
  const { slug = '' } = useParams()
  return <Navigate to={`/restaurants/${slug}/menu/`} replace />
}

// Redirect old `/restaurant/:slug/menu` paths to the canonical menu URL.
function LegacyMenuRedirect() {
  const { slug = '' } = useParams()
  return <Navigate to={`/restaurants/${slug}/menu/`} replace />
}
