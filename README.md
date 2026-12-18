# Non-WEIRD Web dashboard

[Open the recruitment dashboard](https://jensroes.github.io/Non-WEIRD-WEB/) · [Download the offline HTML](https://raw.githubusercontent.com/jensroes/Non-WEIRD-WEB/main/docs/index.html)

Jens Roeser & Rowena Garcia

Compare technology and literacy indicators, inspect historical trends, explore language listings and export CSV files. The initial comparison shows the Philippines and Indonesia. The country selector accepts names and three-letter codes. Choose a single year to avoid comparing different observation dates. Copy link preserves the current selection. Save offline downloads the full dashboard and its data.

## Teaching example

Open [the Philippines in 2024](https://jensroes.github.io/Non-WEIRD-WEB/#places=PHL&indicators=net,smart,mobile,adult&year=2024&view=summary). Ask which percentages refer to all residents and which to people aged 15 or older. Could a participant have internet access and still fail a microphone check? Discuss the browser example in [Garcia, Roeser & Kidd (2025)](https://doi.org/10.1515/lingvan-2021-0040). Use the discussion panel to explore other recruitment questions.

## Coverage and limitations

This December 2026 snapshot covers 218 countries and economies, including places with very limited coverage. The dashboard uses the World Bank economy list plus Taiwan in the Findex data. It does not divide populations into two cultural categories. Area-level measures cannot establish that any individual can complete an online experiment.

- [World Bank](https://data.worldbank.org/) indicators use World Development Indicators (ITU and UNESCO UIS), Africa Development Indicators and Education Statistics. The main extract covers available observations from 2001 onward. Broadband capacity, household computers and PIAAC scores have limited historical coverage. `web/archived.csv` preserves 2017 access estimates and selected earlier observations from the original dashboard’s World Bank snapshot. An older observation is used only where the newer series has no value for that economy. See the [terms of use](https://data.worldbank.org/summary-terms-of-use).
- [Global Findex 2025](https://www.worldbank.org/en/publication/globalfindex/download-data), World Bank. We use national 2024 estimates for all adults aged 15+ and convert fractions to percentages. Fields are con1 (phone ownership), con9a (main phone is a smartphone) and internet (internet use in the past three months). These remain separate from the 2017 access questions.
- Hammarström, H., Forkel, R., Haspelmath, M., & Bank, S. (2026). [Glottolog 5.4](https://github.com/glottolog/glottolog-cldf). Max Planck Institute for Evolutionary Anthropology. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We group language-level records by listed country codes and match Glottocodes to [Agglomerated Endangerment Status](https://glottolog.org/langdoc/status) in the CLDF values and codes tables. The default omits only `aes-extinct`. Nearly extinct and unassessed records remain visible. **Include languages marked extinct** restores the full catalogue, including languages that may be undergoing revitalisation. The classification is global and may differ from local usage. A language may occur in several areas. Counts do not estimate speaker numbers. Unmatched codes are omitted. Jersey and Guernsey are combined under Channel Islands.
- [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/) 1:50m country boundaries, simplified for display. Small areas can appear as points. Country codes link data and polygons, with explicit exceptions in the preparation script. Map geometry is illustrative.

## Maintenance

GitHub Pages serves only `/docs` on `main`. To edit, change the source files in `web/`, then run from the repository root:

```sh
python3 web/build.py
python3 web/check.py
```

The checked-in data and Python standard library are sufficient for this build. Open `docs/index.html` directly to preview. The dashboard makes no external data requests. Links to sources and language records require internet access.

To review a new data release, use Python 3 with requests and GDAL (osgeo) and a cache directory outside this repository:

```sh
python3 web/prepare.py /tmp/non-weird-inputs --refresh
python3 web/build.py
python3 web/check.py
```

Review source versions, survey definitions, geography, year limits, snapshot dates and regression values before publishing a refresh. The CSV export covers selected places, with all years for Trends, the displayed measure for Map, and language listings for selected places under the current extinction filter, including a column for AES status. Text search only affects the on-screen list. Blank observations remain missing.

The earlier R/Shiny implementation is retained in the repository for reference. Its local data directory and hosting are independent of the Pages build. The original GPL licence applies to the code. Data retain their respective source terms.
