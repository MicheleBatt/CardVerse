import React, { useState, useEffect, useRef } from "react";
import { isDefined } from "../../utils/utils";
import I18n from 'i18n.js.erb';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix per l'icona di default di Leaflet in webpack
delete L.Icon.Default.prototype._getIconUrl;

// SVG per pin viola personalizzato con icona movimento
const createPurpleMarkerSVG = (size, iconUrl, movementType, isHover = false) => {
  const width = size;
  const height = size * 1.63; // Mantiene proporzioni simili al marker standard
  const iconSize = isHover ? 20 : 14; // Icona leggermente più grande per hover ma non troppo
  const iconX = 12.5 - (iconSize / 2);
  const iconY = 12.5 - (iconSize / 2);

  // Per le icone bianche (home e handshake), aggiungo sfondo blu
  // Solo l'icona AiGrading è già colorata, le altre sono bianche
  const needsBlueBackground = movementType === 'grader_company';
  const backgroundCircleRadius = iconSize / 2 + 1;

  return `
    <svg width="${width}" height="${height}" viewBox="-2 -2 29 45" xmlns="http://www.w3.org/2000/svg">
      <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 1.9 0.4 3.7 1.2 5.3L12.5 41l11.3-23.2c0.8-1.6 1.2-3.4 1.2-5.3C25 5.6 19.4 0 12.5 0z"
            fill="#4F9BE9" stroke="#fff" stroke-width="1.5"/>
      ${needsBlueBackground
        ? `<circle cx="12.5" cy="12.5" r="${backgroundCircleRadius}" fill="#fff"/>`
        : ``
      }
      <image href="${iconUrl}" x="${iconX}" y="${iconY}" width="${iconSize}" height="${iconSize}"/>
    </svg>
  `;
};

// Funzione per ottenere l'URL dell'icona del movimento
const getMovementIconUrl = (movement) => {
  const origin = window.location.origin;
  if (movement.type === 'grader_company') {
    return `${origin}/images/icona-AiGrading.svg`;
  } else if (movement.type === 'transfer') {
    return `${origin}/images/icons/white/handshake.svg`;
  } else {
    return `${origin}/images/icons/white/home.svg`;
  }
};

// Funzione per creare icona normale per un movimento specifico
const createNormalIcon = (movement) => {
  const movementType = movement.type === 'grader_company' ? 'grader_company'
    : movement.type === 'transfer' ? 'transfer'
    : 'home';

  return L.divIcon({
    html: createPurpleMarkerSVG(45, getMovementIconUrl(movement), movementType, false),
    className: 'custom-purple-marker',
    iconSize: [45, 73],
    iconAnchor: [22, 73],
    popupAnchor: [1, -62]
  });
};

// Funzione per creare icona hover per un movimento specifico
const createHoverIcon = (movement) => {
  const movementType = movement.type === 'grader_company' ? 'grader_company'
    : movement.type === 'transfer' ? 'transfer'
    : 'home';

  return L.divIcon({
    html: createPurpleMarkerSVG(90, getMovementIconUrl(movement), movementType, true),
    className: 'custom-purple-marker-hover',
    iconSize: [90, 146],
    iconAnchor: [45, 146],
    popupAnchor: [1, -124]
  });
};

const MovementsMap = ({ movements, showArcs = true }) => {
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const containerRef = useRef(null);
    const markersRef = useRef([]);
    const arcsRef = useRef([]);
    const arcCurvesDataRef = useRef([]); // Salva i dati delle curve per rianimarle
    const [markersReady, setMarkersReady] = useState(false);

    // Funzione per calcolare punti intermedi per una curva Bezier quadratica
    const calculateBezierCurve = (start, end, curvature = 0.3) => {
        const points = [];
        const steps = 50; // Numero di punti per rendere la curva fluida

        // Calcolo il punto di controllo per la curva
        const midLat = (start[0] + end[0]) / 2;
        const midLon = (start[1] + end[1]) / 2;

        // Calcolo l'offset perpendicolare per creare la curva
        const dx = end[1] - start[1];
        const dy = end[0] - start[0];
        const distance = Math.sqrt(dx * dx + dy * dy);

        // Il punto di controllo è spostato perpendicolarmente alla linea
        // SEMPRE verso l'alto (latitudine maggiore = nord)
        const offsetLat = Math.abs(-dx * curvature); // Forza sempre positivo
        const offsetLon = dy * curvature;

        const controlPoint = [midLat + offsetLat, midLon + offsetLon];

        // Genero i punti della curva Bezier quadratica
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const invT = 1 - t;

            // Formula Bezier quadratica: B(t) = (1-t)²P0 + 2(1-t)tP1 + t²P2
            const lat = invT * invT * start[0] +
                       2 * invT * t * controlPoint[0] +
                       t * t * end[0];

            const lon = invT * invT * start[1] +
                       2 * invT * t * controlPoint[1] +
                       t * t * end[1];

            points.push([lat, lon]);
        }

        return points;
    };

    useEffect(() => {
        // Reset markers ready
        setMarkersReady(false);

        // Verifico che ci siano movimenti e coordinate valide
        if (!movements || movements.length === 0) {
            return;
        }

        // Filtro i movimenti con coordinate valide
        const validMovements = movements.filter(
            movement => movement.latitude && movement.longitude
        );

        if (validMovements.length === 0) {
            return;
        }

        // Aspetto che il container sia completamente visibile e renderizzato
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !mapInstanceRef.current && mapRef.current) {
                    // Inizializza la mappa solo quando è visibile
                    setTimeout(() => {
                        try {
                            // Crea la mappa centrata sul primo movimento
                            const map = L.map(mapRef.current, {
                                scrollWheelZoom: true,
                                dragging: true,
                                zoomControl: true,
                                preferCanvas: false,
                                zoomAnimation: true,
                                fadeAnimation: true,
                                markerZoomAnimation: true,
                                trackResize: true,
                                worldCopyJump: false
                            }).setView(
                                [validMovements[0].latitude, validMovements[0].longitude],
                                6
                            );

                            // Aggiungo le tile satellitari di Copernicus (EOX Sentinel-2 cloudless)
                            L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', {
                                attribution: '&copy; <a href="https://s2maps.eu">Sentinel-2 cloudless by EOX</a> &copy; <a href="https://www.esa.int/ESA">ESA</a>',
                                maxZoom: 18,
                                minZoom: 2,
                                tileSize: 256,
                                updateWhenZooming: false,
                                updateWhenIdle: true,
                            }).addTo(map);

                            // Aggiungo marker per ogni movimento
                            const bounds = [];
                            const markerCoordinates = [];
                            const markers = [];

                            validMovements.forEach((movement, index) => {
                                const lat = parseFloat(movement.latitude);
                                const lon = parseFloat(movement.longitude);

                                if (!isNaN(lat) && !isNaN(lon)) {
                                    const coordinates = [lat, lon];
                                    markerCoordinates.push(coordinates);

                                    // Creo il marker con l'icona personalizzata per questo movimento
                                    const marker = L.marker(coordinates, {
                                        icon: createNormalIcon(movement)
                                    }).addTo(map);

                                    // Salvo il riferimento al movimento nel marker per usarlo nell'hover
                                    marker.movementData = movement;

                                    // Aggiungo il popup con informazioni sul movimento
                                    const popupContent = `
                                        <div>
                                            <strong>Movimento ${index + 1}</strong><br/>
                                            Lat: ${lat.toFixed(6)}<br/>
                                            Lon: ${lon.toFixed(6)}
                                            ${movement.timestamp ? `<br/>Data: ${movement.timestamp}` : ''}
                                            ${movement.location ? `<br/>Luogo: ${movement.location}` : ''}
                                        </div>
                                    `;
                                    marker.bindPopup(popupContent);

                                    // Salvo il marker per poterlo manipolare dopo
                                    markers.push(marker);

                                    bounds.push(coordinates);
                                }
                            });

                            // Salvo i marker nel ref
                            markersRef.current = markers;

                            // Notifico che i marker sono pronti
                            setTimeout(() => {
                                setMarkersReady(true);
                            }, 500);

                            // Salvo i dati delle coordinate per poter rianimare gli archi
                            arcCurvesDataRef.current = [];
                            for (let i = 0; i < markerCoordinates.length - 1; i++) {
                                arcCurvesDataRef.current.push({
                                    start: markerCoordinates[i],
                                    end: markerCoordinates[i + 1]
                                });
                            }

                            // Disegno archi arancioni curvi che collegano i movimenti in sequenza
                            const arcs = [];
                            if (markerCoordinates.length > 1) {
                                // Funzione per animare il disegno di un singolo arco
                                const animateArc = (arcIndex) => {
                                    if (arcIndex >= markerCoordinates.length - 1) {
                                        // Tutti gli archi sono stati disegnati
                                        arcsRef.current = arcs;
                                        return;
                                    }

                                    const start = markerCoordinates[arcIndex];
                                    const end = markerCoordinates[arcIndex + 1];

                                    // Calcolo i punti per la curva Bezier
                                    const curvePoints = calculateBezierCurve(start, end, 0.15);

                                    // Creo la curva INIZIALMENTE INVISIBILE
                                    const arc = L.polyline(curvePoints, {
                                        color: '#FF8C00',         // Arancione
                                        weight: 4,                // Spessore della linea
                                        opacity: 0,               // INVISIBILE all'inizio
                                        smoothFactor: 0,          // Disabilito smoothing (già abbiamo la curva)
                                        lineCap: 'round',         // Estremità arrotondate
                                        lineJoin: 'round',        // Giunzioni arrotondate
                                        noClip: true,             // Assicuro che la linea non venga tagliata
                                        className: `arc-path-${arcIndex}` // Classe per identificare l'arco
                                    }).addTo(map);

                                    arcs.push(arc);

                                    // Aspetto che l'elemento sia nel DOM
                                    setTimeout(() => {
                                        // Trovo l'elemento path SVG
                                        const pathElement = arc._path;
                                        if (pathElement) {
                                            // Calcolo la lunghezza del path
                                            const pathLength = pathElement.getTotalLength();

                                            // STEP 1: Imposto dash array e offset iniziale (arco invisibile)
                                            pathElement.style.strokeDasharray = `${pathLength}`;
                                            pathElement.style.strokeDashoffset = `${pathLength}`;

                                            // STEP 2: Forzo un reflow per assicurarsi che i valori siano applicati
                                            pathElement.getBoundingClientRect();

                                            // STEP 3: Rendo l'arco visibile usando Leaflet
                                            arc.setStyle({ opacity: 0.8 });

                                            // STEP 4: Imposto la transizione
                                            pathElement.style.transition = 'stroke-dashoffset 1.5s ease-in-out';

                                            // STEP 5: Trigger animation dopo un piccolo delay
                                            setTimeout(() => {
                                                pathElement.style.strokeDashoffset = '0';
                                            }, 10);
                                        }

                                        // Dopo 1 secondo (più il tempo dell'animazione), disegno il prossimo arco
                                        setTimeout(() => {
                                            animateArc(arcIndex + 1);
                                        }, 1000);
                                    }, 100);
                                };

                                // Inizio l'animazione dal primo arco
                                animateArc(0);
                            } else {
                                // Nessun arco da disegnare
                                arcsRef.current = arcs;
                            }

                            // Forzo il ridimensionamento multiplo per risolvere problemi di tile
                            setTimeout(() => {
                                map.invalidateSize(true);

                                // Adatto la vista della mappa per mostrare tutti i marker
                                if (bounds.length > 1) {
                                    map.fitBounds(bounds, { padding: [50, 50] });
                                } else if (bounds.length === 1) {
                                    map.setView(bounds[0], 10);
                                }

                                // Forzo un altro resize dopo il fit
                                setTimeout(() => {
                                    map.invalidateSize(true);
                                }, 100);
                            }, 300);

                            mapInstanceRef.current = map;
                        } catch (error) {
                            console.error('Errore inizializzazione mappa:', error);
                        }
                    }, 100);
                }
            });
        }, { threshold: 0.1 });

        if (containerRef.current) {
            observer.observe(containerRef.current);
        }

        // Cleanup quando il componente viene smontato
        return () => {
            observer.disconnect();
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
            }
        };
    }, [movements]);

    // Gestisco la visibilità e animazione degli archi
    useEffect(() => {
        if (!mapInstanceRef.current) {
            return;
        }

        if (showArcs) {
            // Rimuovo archi esistenti
            arcsRef.current.forEach(arc => {
                if (mapInstanceRef.current.hasLayer(arc)) {
                    mapInstanceRef.current.removeLayer(arc);
                }
            });

            // Rianimo gli archi se abbiamo i dati salvati
            if (arcCurvesDataRef.current.length > 0) {
                const newArcs = [];

                // Funzione per animare il disegno di un singolo arco
                const animateArc = (arcIndex) => {
                    if (arcIndex >= arcCurvesDataRef.current.length) {
                        // Tutti gli archi sono stati disegnati
                        arcsRef.current = newArcs;
                        return;
                    }

                    const { start, end } = arcCurvesDataRef.current[arcIndex];

                    // Calcolo i punti per la curva Bezier
                    const curvePoints = calculateBezierCurve(start, end, 0.15);

                    // Creo la curva INIZIALMENTE INVISIBILE
                    const arc = L.polyline(curvePoints, {
                        color: '#FF8C00',        // Arancione
                        weight: 4,                // Spessore della linea
                        opacity: 0,               // INVISIBILE all'inizio
                        smoothFactor: 0,          // Disabilita smoothing
                        lineCap: 'round',         // Estremità arrotondate
                        lineJoin: 'round',        // Giunzioni arrotondate
                        noClip: true              // Assicura che la linea non venga tagliata
                    }).addTo(mapInstanceRef.current);

                    newArcs.push(arc);

                    // Aspetto che l'elemento sia nel DOM
                    setTimeout(() => {
                        // Trovo l'elemento path SVG
                        const pathElement = arc._path;
                        if (pathElement) {
                            // Calcolo la lunghezza del path
                            const pathLength = pathElement.getTotalLength();

                            // STEP 1: Imposto dash array e offset iniziale
                            pathElement.style.strokeDasharray = `${pathLength}`;
                            pathElement.style.strokeDashoffset = `${pathLength}`;

                            // STEP 2: Forzo un reflow
                            pathElement.getBoundingClientRect();

                            // STEP 3: Rendo l'arco visibile
                            arc.setStyle({ opacity: 0.8 });

                            // STEP 4: Imposto la transizione
                            pathElement.style.transition = 'stroke-dashoffset 1.5s ease-in-out';

                            // STEP 5: Trigger animation
                            setTimeout(() => {
                                pathElement.style.strokeDashoffset = '0';
                            }, 10);
                        }

                        // Dopo 1 secondo, disegno il prossimo arco
                        setTimeout(() => {
                            animateArc(arcIndex + 1);
                        }, 1000);
                    }, 100);
                };

                // Inizio l'animazione dal primo arco
                animateArc(0);
            }
        } else {
            // Nascondo archi
            arcsRef.current.forEach(arc => {
                if (mapInstanceRef.current.hasLayer(arc)) {
                    mapInstanceRef.current.removeLayer(arc);
                }
            });
        }
    }, [showArcs]);

    // Gestisco l'hover sulla lista dei movimenti
    useEffect(() => {
        if (!markersReady) {
            return;
        }

        // Aspetto un po' per assicurarsi che il DOM della lista sia renderizzato
        const timeoutId = setTimeout(() => {
            const movementsList = document.getElementById('movements-list');
            if (!movementsList || markersRef.current.length === 0) {
                return;
            }

            const movementItems = movementsList.querySelectorAll('[data-movement-index]');

            const handleMouseEnter = (event) => {
                const index = parseInt(event.currentTarget.getAttribute('data-movement-index'));
                if (markersRef.current[index] && markersRef.current[index].movementData) {
                    const movement = markersRef.current[index].movementData;
                    markersRef.current[index].setIcon(createHoverIcon(movement));
                }
            };

            const handleMouseLeave = (event) => {
                const index = parseInt(event.currentTarget.getAttribute('data-movement-index'));
                if (markersRef.current[index] && markersRef.current[index].movementData) {
                    const movement = markersRef.current[index].movementData;
                    markersRef.current[index].setIcon(createNormalIcon(movement));
                }
            };

            movementItems.forEach(item => {
                item.addEventListener('mouseenter', handleMouseEnter);
                item.addEventListener('mouseleave', handleMouseLeave);
            });

            // Cleanup
            return () => {
                movementItems.forEach(item => {
                    item.removeEventListener('mouseenter', handleMouseEnter);
                    item.removeEventListener('mouseleave', handleMouseLeave);
                });
            };
        }, 100);

        return () => clearTimeout(timeoutId);
    }, [markersReady]);


    return (
        <div ref={containerRef} className="w-100 bg-white min-h-vh-50 py-4 px-0 px-xl-4">
            <div
                ref={mapRef}
                style={{
                    position: 'relative',
                    height: '600px',
                    width: '100%',
                    maxWidth: '100%',
                    borderRadius: '8px',
                    border: '2px solid #ddd',
                    overflow: 'hidden',
                    zIndex: 1
                }}
            />
        </div>
    );
};



const Cardverse = ({ movements }) => {
    const [showArcs, setShowArcs] = useState(true);

    return (
        <div className="pb-5 w-100 m-auto">
            <div className='d-flex row mx-0 my-4 pt-1 align-items-end'>
                <div className='col-7 col-sm-8 col-md-9 col-lg-9 col-xl-9 col-xxl-9-dot-5 col-xxxl-10 pl-md-3 pl-lg-5 pr-0'>
                    <div className="border-bottom-light-gray">
                        <span className="certificate-page-title-label">{I18n.t('js.certificatePage.cardVerse.title').toUpperCase()}</span>
                    </div>
                </div>
                <div className='d-flex justify-content-start col-5 col-sm-4 col-md-3 col-lg-3 col-xl-3 col-xxl-2-dot-5 col-xxxl-2 pl-0'>
                    <img alt="" className='logo-aig-certificate-width' src={'/images/logo-AIGRADING-white.png'} />
                </div>
            </div>

            <div className="row w-100 m-auto">
                <div className="col-12 col-xl-9">
                    <div className="d-block d-md-flex">
                      <div className="d-block pl-md-3 pl-lg-4">
                        <h4 className="my-0" style={{ fontSize: '36px' }}>
                          {I18n.t('js.certificatePage.cardVerse.copernicusMapping')}
                        </h4>
                        <h5 className="my-0 pms-sub-title" style={{ fontSize: '24px' }}>
                          {I18n.t('js.certificatePage.cardVerse.fromSentinel2')}
                        </h5>
                      </div>

                      {/* Toggle per mostrare/nascondere gli archi */}
                      <div className="px-0 px-md-5 mt-4 mt-md-0">
                        <div className="border-aiG-light-gray br-8px">
                          <div className="d-flex align-items-center mb-1 mt-3">
                            <h6 className="my-0 pms-sub-title">
                              {I18n.t('js.certificatePage.cardVerse.showArcs').toUpperCase()}
                            </h6>
                          </div>
                          <label className="switch mb-0">
                            <input
                              type="checkbox"
                              checked={showArcs}
                              onChange={(e) => setShowArcs(e.target.checked)}
                            />
                            <span className="slider round"></span>
                          </label>
                        </div>
                      </div>
                    </div>

                    <div id="movements_map" className="min-h-vh-50">
                        <MovementsMap movements={movements} showArcs={showArcs} />
                    </div>
                </div>

                <div className="col-12 col-xl-3 d-block">
                    <h4 className="mt-0 mb-4 mb-xl-5" style={{ fontSize: '36px' }}>
                        {I18n.t('js.certificatePage.cardVerse.galileoCoordinates')}
                    </h4>

                    <div className="d-block" id="movements-list">
                        <div className="row w-100 m-auto p-2 border-bottom-aiG-light-gray-imp ">
                            <div className="col-3">
                                <h6 className="my-0 pms-sub-title">
                                    {I18n.t('js.certificatePage.cardVerse.movements.events').toUpperCase()}
                                </h6>
                            </div>
                            <div className="col-3">
                              <h6 className="my-0 pms-sub-title">
                                {I18n.t('js.certificatePage.cardVerse.movements.timestamps').toUpperCase()}
                              </h6>
                            </div>
                            <div className="col-3">
                                <h6 className="my-0 pms-sub-title">
                                    {I18n.t('js.certificatePage.cardVerse.movements.latitude').toUpperCase()}
                                </h6>
                            </div>
                            <div className="col-3">
                                <h6 className="my-0 pms-sub-title">
                                    {I18n.t('js.certificatePage.cardVerse.movements.longitude').toUpperCase()}
                                </h6>
                            </div>
                        </div>

                        {
                            movements.map((movement, index) => {
                                return <div
                                    className="row w-100 m-auto p-2 border-bottom-aiG-light-gray-imp cursor-pointer on-hover-bg-aig-light-gradient"
                                    key={`movement_${index}`}
                                    data-movement-index={index}
                                >
                                    <div className="col-3 d-flex align-items-center">
                                        {
                                            movement.type === 'grader_company' ?
                                                <img src={window.location.origin + `/images/icona-AiGrading.svg`} width="30" height="30" className="ml-1 movement_icon"/>
                                            :
                                                <div className="d-flex bg-aig-blue p-2 justify-content-center align-items-center br-50px">
                                                    <img src={window.location.origin + `/images/icons/white/${movement.type === 'transfer' ? 'handshake' : 'home'}.svg`} width="20" height="20" className="movement_icon"/>
                                                </div>

                                        }
                                    </div>

                                    <div className="col-3 pt-1">
                                      <p className="my-0 font-size-12px">
                                        {movement.date}
                                      </p>
                                      <p className="my-0 font-size-12px">
                                        {movement.time}
                                      </p>
                                      <p className="my-0 font-size-12px">
                                        {isDefined(movement.galileo_timestamp) && movement.galileo_timestamp > 0 ? I18n.t('js.certificatePage.cardVerse.movements.galileoTimestamp') + ': ' + movement.galileo_timestamp.toString() : ''}
                                      </p>
                                    </div>

                                    <div className="col-3 pt-1">
                                        <h6 className="my-0 pms-sub-title">
                                            {movement.latitude}
                                        </h6>
                                    </div>

                                    <div className="col-3 pt-1">
                                        <h6 className="my-0 pms-sub-title">
                                            {movement.longitude}
                                        </h6>
                                    </div>
                                </div>
                            })
                        }
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Cardverse;
