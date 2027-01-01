const notFound=(req,res)=>res.status(404).json({message:"Resource not found"});
const errorHandler=(err,req,res,next)=>{
  if (err.type==="entity.too.large") return res.status(413).json({message:"Request too large"});
  if (err.type==="entity.parse.failed" || err.name==="CastError" || err.name==="ValidationError")
    return res.status(400).json({message:"Invalid request"});
  if (err.code===11000) return res.status(409).json({message:"Duplicate record"});
  return res.status(500).json({message:"Request failed"});
};
module.exports={notFound,errorHandler};
