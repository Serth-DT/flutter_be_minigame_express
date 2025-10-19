export function notFound() {
  return (req, res) => {
    res.status(404).json({
      errorId: null,
      message: 'Resource not found'
    });
  };
}

