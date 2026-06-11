# 1. trinn på reise - Cesium-presentasjon

Presentasjonen er publisert på:

```text
https://geogaard.github.io/1-trinn-pa-reise/
```

Start en lokal webserver fra prosjektmappen:

```bash
python3 -m http.server 8088
```

Åpne deretter:

```text
http://127.0.0.1:8088
```

## Redigere reisemål

Åpne editoren:

```text
http://127.0.0.1:8088/editor.html
```

I editoren kan du:

- dra reisemål for å endre rekkefølgen
- legge til og slette reisemål
- endre flagg, uke, aktivitet, sitat og koordinater
- eksportere en oppdatert `destinations.json`

Erstatt prosjektets eksisterende `destinations.json` med den eksporterte filen,
og last presentasjonen på nytt.

Presentasjonsinnstillinger som skolepunkt, standard karttema, standard
hastighet, full retur og sluttekst ligger i `config.json`.

Presentasjonen bruker CesiumJS og OpenStreetMap fra CDN og krever derfor
internettilgang. Den krever ikke Cesium Ion-token.

## Publisering

Nettstedet publiseres direkte fra `main`-grenen med GitHub Pages. Endringer
som pushes til repositoryet blir tilgjengelige på nett etter kort tid.
