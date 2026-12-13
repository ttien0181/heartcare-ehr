// Heartcare EHR: heart failure tablets that the upstream RxNorm extract (medication-list.js) does not have.
// Codes and names are the ones the Heartcare CDS Service uses (app/data/fhir/fhir_codes.yaml, source VSAC),
// so the CDS Service recognises them in a draft order.
const heartcareMedications = [
  { id: '1656340', name: 'sacubitril 24 MG / valsartan 26 MG Oral Tablet' },
  { id: '1656349', name: 'sacubitril 49 MG / valsartan 51 MG Oral Tablet' },
  { id: '1656354', name: 'sacubitril 97 MG / valsartan 103 MG Oral Tablet' },
  { id: '1649485', name: 'ivabradine 5 MG Oral Tablet' },
  { id: '865154', name: 'bisoprolol fumarate 1.25 MG Oral Tablet' },
];

export default heartcareMedications;
