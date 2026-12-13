/**
 * Heartcare EHR settings. The EHR (the CDS Client) is this sandbox, pointed at the Heartcare FHIR Server (read-only,
 * synthetic heart failure patients) and the Heartcare CDS Service.
 *
 * Both URLs can be changed at build time with environment variables (on Vercel: Project Settings, Environment
 * Variables), then rebuilt. Webpack writes the values into the bundle (see webpack.config.common.js).
 */
export const DEFAULT_FHIR_SERVER = process.env.EHR_FHIR_SERVER
  || 'https://heartcare-fhir.vercel.app';

export const DEFAULT_CDS_DISCOVERY_URL = process.env.EHR_CDS_DISCOVERY_URL
  || 'https://heartcare-cds.onrender.com/cds-services';
