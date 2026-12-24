# Własne grafiki mapy (PNG)

Gra obsługuje podmienianie wszystkich grafik mapy za pomocą plików **PNG**. Jeśli danego pliku nie ma na dysku, gra automatycznie użyje domyślnej figury rysowanej kodem.

## Gdzie wrzucać pliki

Wszystkie pliki umieszczaj w katalogu:

```text
apps/client/public/assets/
├── tiles/
└── markers/
```

Po dodaniu lub podmianie pliku PNG wystarczy odświeżyć przeglądarkę (lub ponownie uruchomić build `npm run build`).

## Zalecane wymiary i format

- **Format:** PNG (dla markerów i obiektów najlepiej z przezroczystym tłem).
- **Rozmiar:** `64×64 px` lub `128×128 px` (ostrzejsze przy przybliżeniu). Kafel mapy ma w świecie gry rozmiar `64×64`.
- **Przyciemnienie mgły wojny:** kafelki poza aktualnym zasięgiem wzroku są automatycznie przyciemniane przez silnik gry (`tint`), więc nie musisz tworzyć osobnych ciemnych wersji.

## Kafelki terenu (`apps/client/public/assets/tiles/`)

| Plik | Co przedstawia |
| --- | --- |
| `ground.png` | Zwykły teren / trawa |
| `forest.png` | Las |
| `obstacle.png` | Przeszkoda / góra |
| `unknown.png` | Nieodkryty teren (mgła wojny; opcjonalny — domyślnie czarny) |

## Markery i obiekty (`apps/client/public/assets/markers/`)

| Plik | Co przedstawia |
| --- | --- |
| `own-hero.png` | Twój bohater |
| `enemy-hero.png` | Bohater przeciwnika |
| `own-town.png` | Twoje miasto |
| `enemy-town.png` | Miasto przeciwnika |
| `gold.png` | Złoto na mapie |
| `wood.png` | Drewno na mapie |
| `camp.png` | Obóz / siedlisko |
| `neutral.png` | Neutralny oddział |
| `item.png` | Przedmiot / artefakt |

## Czego ten mechanizm nie obejmuje

- **Zasięg ruchu, ścieżki i ramka zaznaczenia** — rysowane dynamicznie wektorowo przez silnik gry.
- **Liczby / etykiety na markerach** — dynamiczny tekst wyświetlany na wierzchu obrazka.
- **Interfejs (HUD, lobby, okno miasta, walki)** — stylowany w HTML/CSS.
