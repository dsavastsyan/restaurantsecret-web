import { useEffect, useMemo, useRef, useState } from 'react'
import { AttributionControl, Circle, MapContainer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import 'leaflet.markercluster'
import './catalog-map.css'
import CleanMapBaseLayer from './map/CleanMapBaseLayer'
import InstagramIcon from './InstagramIcon.jsx'
import MetroStationsLayer from './map/MetroStationsLayer'
import MetroStationsText from './MetroStationsText'
import { normalizeInstagramUrl } from '@/lib/instagram'
import { getCatalogMapPointKey, normalizeCatalogMetroStations } from '@/lib/catalogMapItems'
import ServiceUnavailable from '@/components/ServiceUnavailable.jsx'
import { isServiceUnavailableError } from '@/lib/serviceUnavailable.js'

const MOSCOW_CENTER = [55.751244, 37.618423]
const DEFAULT_ZOOM = 10
const EMPTY_POINTS = []

const getRestaurantPoint = (restaurant) => {
  const lat = Number(restaurant?.lat)
  const lon = Number(restaurant?.lon ?? restaurant?.lng)
  return Number.isFinite(lat) && Number.isFinite(lon) ? [lat, lon] : null
}

// Ресторан только с обычным меню и нашей оценкой КБЖУ: светлый пин с пунктиром и «≈»
// вместо точки (решение 27.11, развилка 3).
const createPinIcon = (selected = false, estimated = false) => L.divIcon({
  className: 'catalog-map-pin-wrapper',
  iconSize: selected ? [40, 48] : [34, 42],
  iconAnchor: selected ? [20, 47] : [17, 41],
  html: `
    <svg class="catalog-map-pin${selected ? ' is-selected' : ''}${estimated ? ' is-estimated' : ''}" viewBox="0 0 34 42" aria-hidden="true">
      <path class="catalog-map-pin__body" d="M17 1.5C8.7 1.5 2 8 2 16c0 10.5 11.4 22.2 14.1 24.8a1.3 1.3 0 0 0 1.8 0C20.6 38.2 32 26.5 32 16 32 8 25.3 1.5 17 1.5Z" />
      ${estimated
        ? '<text class="catalog-map-pin__approx" x="17" y="21" text-anchor="middle">≈</text>'
        : '<circle class="catalog-map-pin__center" cx="17" cy="16" r="5.25" />'}
    </svg>
  `,
})

function CatalogMapMarkers({ restaurants, selectedKey, onSelectRestaurant }) {
  const map = useMap()
  const clusterRef = useRef(null)

  useEffect(() => {
    if (!clusterRef.current) {
      clusterRef.current = L.markerClusterGroup({
        chunkedLoading: true,
        showCoverageOnHover: false,
        maxClusterRadius: 42,
      })
      map.addLayer(clusterRef.current)
    }

    const cluster = clusterRef.current
    cluster.clearLayers()

    restaurants.forEach((restaurant) => {
      const point = getRestaurantPoint(restaurant)
      if (!point) return

      const key = getCatalogMapPointKey(restaurant)
      const marker = L.marker(point, {
        icon: createPinIcon(Boolean(selectedKey && key === selectedKey), restaurant?.kbjuKind === 'estimated'),
        keyboard: true,
        riseOnHover: true,
        title: restaurant?.name || 'Ресторан',
      })

      marker.on('click', () => onSelectRestaurant(restaurant))
      marker.bindTooltip(restaurant?.name || 'Ресторан', {
        direction: 'top',
        offset: [0, -32],
        opacity: 0.92,
      })
      cluster.addLayer(marker)
    })

    return () => cluster.clearLayers()
  }, [map, onSelectRestaurant, restaurants, selectedKey])

  useEffect(() => () => {
    if (clusterRef.current) map.removeLayer(clusterRef.current)
  }, [map])

  return null
}

function CatalogMapViewport({ restaurants, focusPoints = [], radiusMeters = 0, center, zoom }) {
  const map = useMap()
  const points = useMemo(
    () => {
      const anchors = focusPoints
        .map((point) => [Number(point?.lat), Number(point?.lon)])
        .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon))
      const radiusBoundaryPoints = Number(radiusMeters) > 0
        ? anchors.flatMap(([lat, lon]) => {
            const bounds = L.latLng(lat, lon).toBounds(Number(radiusMeters) * 2)
            const northEast = bounds.getNorthEast()
            const southWest = bounds.getSouthWest()
            return [[northEast.lat, northEast.lng], [southWest.lat, southWest.lng]]
          })
        : []
      return [
        ...restaurants.map(getRestaurantPoint).filter(Boolean),
        ...anchors,
        ...radiusBoundaryPoints,
      ]
    },
    [focusPoints, radiusMeters, restaurants],
  )
  const pointsKey = points.map(([lat, lon]) => `${lat}:${lon}`).join('|')
  const centerLat = Number(center?.[0])
  const centerLon = Number(center?.[1])

  const fit = useRef(() => {})
  fit.current = () => {
    map.invalidateSize()

    if (!points.length) {
      const fallback = Number.isFinite(centerLat) && Number.isFinite(centerLon)
        ? [centerLat, centerLon]
        : MOSCOW_CENTER
      map.setView(fallback, zoom || DEFAULT_ZOOM, { animate: false })
      return
    }

    if (points.length === 1) {
      map.setView(points[0], Math.max(13, zoom || DEFAULT_ZOOM), { animate: false })
      return
    }

    // Поля по высоте карты: в узкой полосе на телефоне крупные поля ломают масштаб.
    const height = map.getSize().y
    map.fitBounds(points, {
      animate: false,
      maxZoom: 14,
      paddingTopLeft: [24, Math.min(72, height * 0.15)],
      paddingBottomRight: [24, Math.min(72, height * 0.15)],
    })
  }

  useEffect(() => { fit.current() }, [centerLat, centerLon, map, pointsKey, zoom])

  // Карта на телефоне меняет высоту, когда сворачивают или разворачивают список.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined
    let height = map.getContainer().clientHeight
    let timer = 0
    const observer = new ResizeObserver(() => {
      const next = map.getContainer().clientHeight
      map.invalidateSize()
      if (next === height) return
      height = next
      window.clearTimeout(timer)
      timer = window.setTimeout(() => fit.current(), 150)
    })
    observer.observe(map.getContainer())
    return () => { window.clearTimeout(timer); observer.disconnect() }
  }, [map])


  return null
}

function CatalogRadiusLayer({ points = EMPTY_POINTS, radiusMeters = 0 }) {
  if (!Number(radiusMeters)) return null

  return points.map((point, index) => {
    const lat = Number(point?.lat)
    const lon = Number(point?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    return (
      <Circle
        key={`${lat}:${lon}:${index}`}
        center={[lat, lon]}
        radius={Number(radiusMeters)}
        interactive={false}
        pathOptions={{
          color: '#5f6e49',
          fillColor: '#5f6e49',
          fillOpacity: 0.14,
          opacity: 0.82,
          weight: 2,
        }}
      />
    )
  })
}

function CatalogMapLocationPicker({ active, onPick }) {
  const map = useMapEvents({
    click(event) {
      if (active) onPick({ lat: event.latlng.lat, lon: event.latlng.lng })
    },
  })

  useEffect(() => {
    const container = map.getContainer()
    container.classList.toggle('is-picking-location', active)
    return () => container.classList.remove('is-picking-location')
  }, [active, map])

  return null
}

const LocationIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 21s7-5.4 7-12a7 7 0 1 0-14 0c0 6.6 7 12 7 12Z" />
    <circle cx="12" cy="9" r="2.3" />
  </svg>
)

export default function CatalogMap({
  restaurants,
  metroStations = EMPTY_POINTS,
  selectedMetroStationNames = EMPTY_POINTS,
  focusPoints = EMPTY_POINTS,
  radiusPoints = EMPTY_POINTS,
  radiusMeters = 0,
  isPickingLocation = false,
  onPickLocation,
  onCancelLocationPick,
  center,
  zoom,
  loading,
  error,
  totalResults,
  suppressEmptyCount = false,
  isFavorite,
  onToggleFavorite,
  onOpenRestaurant,
  onShowList,
  onRetry,
}) {
  const [selectedRestaurant, setSelectedRestaurant] = useState(null)
  const selectedKey = getCatalogMapPointKey(selectedRestaurant)
  const selectedRestaurantInstagramUrl = normalizeInstagramUrl(selectedRestaurant?.instagramUrl)

  useEffect(() => {
    if (!selectedKey) return
    const updated = restaurants.find((restaurant) => getCatalogMapPointKey(restaurant) === selectedKey)
    if (updated) setSelectedRestaurant(updated)
    else setSelectedRestaurant(null)
  }, [restaurants, selectedKey])

  const safeCenter = Number.isFinite(Number(center?.[0])) && Number.isFinite(Number(center?.[1]))
    ? [Number(center[0]), Number(center[1])]
    : MOSCOW_CENTER
  const pointCount = restaurants.filter(getRestaurantPoint).length
  const hasListResultsWithoutPoints = !loading && !error && totalResults > 0 && pointCount === 0
  const hasNoResults = !loading && !error && totalResults === 0 && pointCount === 0

  return (
    <section className="catalog-map-panel" aria-label="Карта ресторанов">
      <div className="catalog-map-panel__count" role="status">
        {loading || suppressEmptyCount
          ? 'Загружаем точки…'
          : error
            ? 'Карта недоступна'
            : `${pointCount.toLocaleString('ru-RU')} на карте`}
      </div>

      <MapContainer
        center={safeCenter}
        zoom={zoom || DEFAULT_ZOOM}
        minZoom={2}
        maxZoom={20}
        scrollWheelZoom
        className="catalog-map-panel__map rs-clean-map"
        attributionControl={false}
      >
        <CleanMapBaseLayer />
        <AttributionControl prefix={false} />
        <MetroStationsLayer stations={metroStations} selectedStationNames={selectedMetroStationNames} />
        <CatalogRadiusLayer points={radiusPoints} radiusMeters={radiusMeters} />
        <CatalogMapViewport
          restaurants={restaurants}
          focusPoints={focusPoints}
          radiusMeters={radiusMeters}
          center={safeCenter}
          zoom={zoom}
        />
        <CatalogMapLocationPicker active={isPickingLocation} onPick={onPickLocation} />
        <CatalogMapMarkers
          restaurants={restaurants}
          selectedKey={selectedKey}
          onSelectRestaurant={setSelectedRestaurant}
        />
      </MapContainer>

      {loading && <div className="catalog-map-panel__loading" aria-hidden="true" />}

      {isPickingLocation && (
        <div className="catalog-map-panel__picker" role="status">
          <span>Нажмите на удобную точку</span>
          <button type="button" onClick={onCancelLocationPick}>Отменить</button>
        </div>
      )}

      {!isPickingLocation && isServiceUnavailableError(error) && (
        <ServiceUnavailable onRetry={onRetry} />
      )}

      {!isPickingLocation && error && !isServiceUnavailableError(error) && (
        <div className="catalog-map-panel__empty" role="status">
          <strong>Карта временно недоступна</strong>
          <span>Все рестораны по-прежнему доступны списком.</span>
          <button type="button" onClick={onShowList}>Посмотреть списком</button>
        </div>
      )}

      {!isPickingLocation && !error && (hasListResultsWithoutPoints || hasNoResults) && (
        <div className="catalog-map-panel__empty" role="status">
          <strong>{hasListResultsWithoutPoints ? 'У найденных ресторанов пока нет координат' : 'По этим фильтрам ничего не найдено'}</strong>
          <span>Попробуйте изменить фильтры или открыть список.</span>
          <button type="button" onClick={onShowList}>Посмотреть списком</button>
        </div>
      )}

      {selectedRestaurant && (
        <article className="catalog-map-card" aria-label={selectedRestaurant.name}>
          <button
            type="button"
            className="catalog-map-card__close"
            aria-label="Закрыть карточку ресторана"
            onClick={() => setSelectedRestaurant(null)}
          >
            ×
          </button>
          <div className="catalog-map-card__heading">
            <span className="catalog-map-card__mark" aria-hidden="true">
              {String(selectedRestaurant.name || 'Р').trim().charAt(0).toUpperCase()}
            </span>
            <div>
              <h2>{selectedRestaurant.name}</h2>
              {selectedRestaurant.cuisine && <p>{selectedRestaurant.cuisine}</p>}
              <MetroStationsText restaurant={selectedRestaurant} className="catalog-map-card__metro" />
            </div>
          </div>
          {(selectedRestaurant.address
            || (!normalizeCatalogMetroStations(selectedRestaurant).length && selectedRestaurant.metro)) && (
            <div className="catalog-map-card__location">
              <LocationIcon />
              <span>{selectedRestaurant.address || selectedRestaurant.metro}</span>
            </div>
          )}
          <div className={`catalog-map-card__actions${selectedRestaurantInstagramUrl ? ' catalog-map-card__actions--with-instagram' : ''}`}>
            <button
              type="button"
              className={`catalog-map-card__favorite${isFavorite(selectedRestaurant.slug) ? ' is-active' : ''}`}
              aria-label={isFavorite(selectedRestaurant.slug) ? 'Удалить из избранного' : 'Добавить в избранное'}
              onClick={() => onToggleFavorite(selectedRestaurant.slug, selectedRestaurant.name)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3A5.9 5.9 0 0 1 12 5.09 5.9 5.9 0 0 1 16.5 3C19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54Z" />
              </svg>
            </button>
            {selectedRestaurantInstagramUrl && (
              <a
                className="catalog-map-card__instagram"
                href={selectedRestaurantInstagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Открыть Instagram"
                title="Instagram"
                onClick={(event) => event.stopPropagation()}
              >
                <InstagramIcon />
              </a>
            )}
            <button
              type="button"
              className="catalog-map-card__open"
              onClick={() => onOpenRestaurant(selectedRestaurant.slug)}
            >
              Открыть меню
            </button>
          </div>
        </article>
      )}
    </section>
  )
}
