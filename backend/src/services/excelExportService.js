import * as XLSX from 'xlsx';

const EXPORT_HEADERS = [
  'Company Name',
  'Website',
  'LinkedIn URL',
  'Category',
  'Location',
  'Favorite',
  'Check Status',
  'Last Checked',
  'Notes',
  'Date Added',
];

const COLUMN_WIDTHS = [
  { wch: 28 }, // Company Name
  { wch: 32 }, // Website
  { wch: 38 }, // LinkedIn URL
  { wch: 24 }, // Category
  { wch: 22 }, // Location
  { wch: 10 }, // Favorite
  { wch: 14 }, // Check Status
  { wch: 14 }, // Last Checked
  { wch: 40 }, // Notes
  { wch: 14 }, // Date Added
];

export const formatExportDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export const mapCompanyToExportRow = (company) => ({
  'Company Name': company.companyName || '',
  Website: company.website || '',
  'LinkedIn URL': company.linkedinUrl || '',
  Category: company.category || '',
  Location: company.location || '',
  Favorite: company.isFavorite ? 'Yes' : 'No',
  'Check Status': company.lastCheckedAt ? 'Checked' : 'Not Checked',
  'Last Checked': formatExportDate(company.lastCheckedAt),
  Notes: company.notes || '',
  'Date Added': formatExportDate(company.createdAt),
});

export const buildCompaniesWorkbookBuffer = (companies = []) => {
  const rows = companies.map(mapCompanyToExportRow);

  const worksheet =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows, { header: EXPORT_HEADERS })
      : XLSX.utils.aoa_to_sheet([EXPORT_HEADERS]);

  worksheet['!cols'] = COLUMN_WIDTHS;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Companies');

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};
