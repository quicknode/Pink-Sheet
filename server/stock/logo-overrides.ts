/** Company website per stock token, so a mark can be fetched by domain when the ticker-keyed source is wrong or missing. */
export const domains: Record<string, string> = {
  AAOI: 'ao-inc.com', AAPL: 'apple.com', ABCL: 'abcellera.com', ADBE: 'adobe.com', AEHR: 'aehr.com', AEIS: 'advancedenergy.com', ALAB: 'asteralabs.com',
  AMAT: 'appliedmaterials.com', AMBA: 'ambarella.com', AMC: 'amctheatres.com', AMD: 'amd.com', AMKR: 'amkor.com', AMZN: 'amazon.com', ANET: 'arista.com',
  APLD: 'applieddigital.com', APP: 'applovin.com', ASML: 'asml.com', ASTS: 'ast-science.com', AUR: 'aurora.tech', AVAV: 'avinc.com', AVGO: 'broadcom.com',
  AXON: 'axon.com', AXTI: 'axt.com', BA: 'boeing.com', BABA: 'alibabagroup.com', BB: 'blackberry.com', BE: 'bloomenergy.com', BMNR: 'bitminetech.io',
  BND: 'vanguard.com', BULL: 'webull.com', CBRS: 'cerebras.ai', CCL: 'carnivalcorp.com', CEG: 'constellationenergy.com', CELH: 'celsius.com', CIEN: 'ciena.com',
  CLOV: 'cloverhealth.com', CLS: 'celestica.com', CLSK: 'cleanspark.com', COHR: 'coherent.com', COIN: 'coinbase.com', COST: 'costco.com', CRCL: 'circle.com',
  CRDO: 'credosemi.com', CRM: 'salesforce.com', CRWD: 'crowdstrike.com', CRWV: 'coreweave.com', CSCO: 'cisco.com', CTSH: 'cognizant.com', CVNA: 'carvana.com',
  DDOG: 'datadoghq.com', DELL: 'dell.com', DIS: 'disney.com', DJT: 'tmtgcorp.com', DOCN: 'digitalocean.com', ELF: 'elfcosmetics.com', EWT: 'ishares.com',
  EWY: 'ishares.com', F: 'ford.com', FICO: 'fico.com', FIG: 'figma.com', FISV: 'fiserv.com', FIX: 'comfortsystemsusa.com', FLNC: 'fluenceenergy.com',
  FLY: 'fireflyspace.com', FTNT: 'fortinet.com', FUTU: 'futuholdings.com', GDX: 'vaneck.com', GE: 'geaerospace.com', GEV: 'gevernova.com', GLD: 'spdrgoldshares.com',
  GLW: 'corning.com', GLXY: 'galaxy.com', GME: 'gamestop.com', GOOGL: 'abc.xyz', HII: 'hii.com', HIMS: 'hims.com', HPE: 'hpe.com', HWM: 'howmet.com',
  IBM: 'ibm.com', IBRX: 'immunitybio.com', INDA: 'ishares.com', INFQ: 'infleqtion.com', INOD: 'innodata.com', INTC: 'intel.com', INTU: 'intuit.com', IONQ: 'ionq.com',
  IREN: 'iren.com', JBL: 'jabil.com', JNJ: 'jnj.com', JOBY: 'jobyaviation.com', JPM: 'jpmorganchase.com', KLAC: 'kla.com', KSS: 'kohls.com', KTOS: 'kratosdefense.com',
  LHX: 'l3harris.com', LITE: 'lumentum.com', LLY: 'lilly.com', LMT: 'lockheedmartin.com', LRCX: 'lamresearch.com', LULU: 'lululemon.com', LUNR: 'intuitivemachines.com',
  MCD: 'mcdonalds.com', MDB: 'mongodb.com', META: 'meta.com', MOD: 'modexus.com', MPWR: 'monolithicpower.com', MRNA: 'modernatx.com', MRVL: 'marvell.com',
  MSFT: 'microsoft.com', MSTR: 'strategy.com', MTSI: 'macom.com', MU: 'micron.com', MXL: 'maxlinear.com', NAVN: 'navan.com', NBIS: 'nebius.com', NET: 'cloudflare.com',
  NFLX: 'netflix.com', NNE: 'nanonuclearenergy.com', NOW: 'servicenow.com', NU: 'nu.com.br', NVDA: 'nvidia.com', NVTS: 'navitassemi.com', OKLO: 'oklo.com',
  ON: 'onsemi.com', ONTO: 'ontoinnovation.com', ORCL: 'oracle.com', OUST: 'ouster.com', P: 'everpure.com', PANW: 'paloaltonetworks.com', PATH: 'uipath.com',
  PENG: 'penguinsolutions.com', PFE: 'pfizer.com', PL: 'planet.com', PLTR: 'palantir.com', POET: 'poet-technologies.com', POWL: 'powellind.com', PR: 'permianres.com',
  PWR: 'quantaservices.com', PYPL: 'paypal.com', QBTS: 'dwavequantum.com', QCOM: 'qualcomm.com', QQQ: 'invesco.com', QUBT: 'quantumcomputinginc.com', RBLX: 'roblox.com',
  RCAT: 'redcat.red', RDDT: 'reddit.com', RDW: 'redwirespace.com', RGTI: 'rigetti.com', RIVN: 'rivian.com', RKLB: 'rocketlabusa.com', RUN: 'sunrun.com',
  SATS: 'echostar.com', SCHD: 'schwab.com', SGOV: 'ishares.com', SHOP: 'shopify.com', SHY: 'ishares.com', SIMO: 'siliconmotion.com', SKHY: 'skhynix.com',
  SLS: 'sellaslifesciences.com', SLV: 'ishares.com', SMCI: 'supermicro.com', SMH: 'vaneck.com', SMR: 'nuscalepower.com', SNAP: 'snap.com', SNDK: 'sandisk.com',
  SNOW: 'snowflake.com', SOFI: 'sofi.com', SOUN: 'soundhound.com', SOXX: 'ishares.com', SPCX: 'spacex.com', SPMO: 'invesco.com', SPY: 'ssga.com', TE: 't1energy.com',
  TEAM: 'atlassian.com', TEM: 'tempus.com', TER: 'teradyne.com', TSEM: 'towersemi.com', TSLA: 'tesla.com', TSM: 'tsmc.com', TTD: 'thetradedesk.com', TTEQ: 'troweprice.com',
  TTWO: 'take2games.com', UBER: 'uber.com', UMC: 'umc.com', UNH: 'unitedhealthgroup.com', UPS: 'ups.com', USAR: 'usare.com', USO: 'uscfinvestments.com', V: 'visa.com',
  VICR: 'vicorpower.com', VRT: 'vertiv.com', VSAT: 'viasat.com', VST: 'vistracorp.com', VTI: 'vanguard.com', WDAY: 'workday.com', WDC: 'westerndigital.com',
  WULF: 'terawulf.com', WYFI: 'whitefiber.com', XLK: 'ssga.com', XNDU: 'xanadu.ai', XOM: 'exxonmobil.com', ZETA: 'zetaglobal.com', ZM: 'zoom.com', ZS: 'zscaler.com',
}

/** Tokens whose ticker-keyed mark is wrong or missing: skip that source and go straight to the company site. */
export const skipTicker = new Set<string>([
  // ticker-keyed mark is wrong or missing
  'SPCX', 'BMNR', 'FIG', 'CRCL', 'NAVN', 'TTEQ', 'XNDU', 'WYFI', 'PENG', 'SKHY', 'TE', 'PR', 'FLY', 'CBRS', 'MOD', 'BULL', 'GLXY', 'USAR', 'SNDK', 'CRWV', 'NBIS',
  'OKLO', 'TSEM', 'SCHD', 'DJT', 'LHX', 'POET', 'NVTS', 'WDC', 'GLD', 'AXTI', 'TSM', 'F',
  // ticker-keyed mark is a pre-rebrand logo (Dec 2025 sweep): IREN (Iris Energy), JNJ (2023), MU (2022), NOW (2024), ON (onsemi 2021), PFE (2021 helix), RUN (2024), UNH (2024), COHR (2022), NNE
  'IREN', 'JNJ', 'MU', 'NOW', 'ON', 'PFE', 'RUN', 'UNH', 'COHR', 'NNE',
  // ticker-keyed mark is a wordmark; the company site carries a square brand mark that reads at 16px
  'AAOI', 'AVAV', 'CLS', 'FLNC', 'HPE', 'JBL', 'LITE', 'LRCX', 'MPWR', 'QBTS', 'QUBT', 'RCAT', 'RGTI', 'SATS', 'VSAT', 'VST', 'ZM',
])

/** Direct image URLs for marks that neither source gets right. `keep` skips background keying for a mark that is
 *  already a clean transparent silhouette but fills its own canvas edge to edge. */
export const urls: Record<string, { url: string; keep?: boolean }> = {
  MSFT: { url: 'https://upload.wikimedia.org/wikipedia/commons/4/44/Microsoft_logo.svg', keep: true },
  MSTR: { url: 'https://icons.duckduckgo.com/ip3/strategy.com.ico' }, // Strategy (2025 rebrand): FMP still serves the MicroStrategy badge
  SOXX: { url: 'https://financialmodelingprep.com/image-stock/EWT.png' }, // the iShares wordmark, as for the other iShares funds
  TSM: { url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Tsmc-text.svg' }, // both favicon services serve a blurry 16px tsmc
  SMCI: { url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Super%20Micro%20Computer%20Logo.svg' }, // favicon is 16px and muddy
}
