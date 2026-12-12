/**
 * Heartcare EMR settings. The EMR is this sandbox, pointed at the Heartcare kho dữ liệu (a read-only FHIR server
 * with synthetic heart failure patients) and the Heartcare CDSS.
 *
 * Both URLs can be changed at build time with environment variables (on Vercel: Project Settings, Environment
 * Variables), then rebuilt. Webpack writes the values into the bundle (see webpack.config.common.js).
 */
export const DEFAULT_FHIR_SERVER = process.env.EMR_FHIR_SERVER
  || 'https://heartcare-kho-du-lieu.onrender.com';

export const DEFAULT_CDS_DISCOVERY_URL = process.env.EMR_CDS_DISCOVERY_URL
  || 'https://agent-cdss.onrender.com/cds-services';
