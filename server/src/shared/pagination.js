export const getPagination = (
  query = {},
  { defaultPageSize = 25, maxPageSize = 50 } = {},
) => {
  const parse = (value, fallback) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
  };
  const page = Math.min(10000, parse(query.page, 1));
  const pageSize = Math.min(
    maxPageSize,
    parse(query.pageSize, defaultPageSize),
  );
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

export const paginatedResponse = (
  res,
  message,
  data,
  total,
  { page, pageSize },
) =>
  res.json({
    success: true,
    message,
    data,
    pagination: {
      page,
      pageSize,
      total,
      hasMore: page * pageSize < total,
    },
  });
