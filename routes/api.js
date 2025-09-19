'use strict';

const fetch = (url, init) => import('node-fetch').then(module => module.default(url, init));
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGO_URI);
const { Schema } = mongoose;

module.exports = function (app) {
  app.use(bodyParser.json());
  app.use(bodyParser.urlencoded({ extended: true }));

  const stockSchema = new Schema({
    stock: String,
    price: Number,
    likes: Number,
    likedIPs: [String]
  });
  const Stock = mongoose.model('Stock', stockSchema);

  async function fetchStockData(symbol, like = false, ip = null) {
    const url = `https://stock-price-checker-proxy.freecodecamp.rocks/v1/stock/${symbol}/quote`;
    
    try {
      const response = await fetch(url);
      const apiData = await response.json();
      let stockDoc = await Stock.findOne({ stock: apiData.symbol });
      
      if (stockDoc) {
        console.log("Updating existing stock...");
        stockDoc.price = apiData.latestPrice;
        
        if (like && ip && !stockDoc.likedIPs.includes(ip)) {
          stockDoc.likes += 1;
          stockDoc.likedIPs.push(ip);
        }
        
        await stockDoc.save();
        return {
          symbol: stockDoc.stock,
          price: stockDoc.price,
          likes: stockDoc.likes
        };
      } else {
        console.log("Creating new stock...");
        const likedIPs = (like && ip) ? [ip] : [];
        const initialLikes = (like && ip) ? 1 : 0;
        
        const newStock = new Stock({
          stock: apiData.symbol,
          price: apiData.latestPrice,
          likes: initialLikes,
          likedIPs: likedIPs
        });
        await newStock.save();
        return {
          symbol: newStock.stock,
          price: newStock.price,
          likes: newStock.likes
        };
      }
    } catch (error) {
      console.error("Error in fetchStockData: ", error.message);
      throw error;
    }
  }

  app.route('/api/stock-prices')
    .get(async function (req, res){
      const stock = req.query.stock;
      const like = req.query.like === 'true';
      const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
      
      try {
        if (Array.isArray(stock)) {
          // Multiple stocks
          const stockDataArray = await Promise.all(
            stock.map(symbol => fetchStockData(symbol, like, ip))
          );
          
          // Calculate rel_likes
          const likes1 = stockDataArray[0].likes;
          const likes2 = stockDataArray[1].likes;
          const relLikes1 = likes1 - likes2;
          const relLikes2 = likes2 - likes1;
          
          const stocks = [
            {
              stock: stockDataArray[0].symbol,
              price: parseFloat(stockDataArray[0].price),
              rel_likes: relLikes1
            },
            {
              stock: stockDataArray[1].symbol,
              price: parseFloat(stockDataArray[1].price),
              rel_likes: relLikes2
            }
          ];
          
          const response = {
            stockData: stocks
          };
          res.json(response);
        } else {
          // Single stock
          const stockData = await fetchStockData(stock, like, ip);
          console.log("New Stock Data: ", stockData);
          const response = {
            stockData:{
              stock: stockData.symbol,
              price: parseFloat(stockData.price),
              likes: stockData.likes
            }
          };
          res.json(response);
        }
      } catch (error) {
        console.error("Route error: ", error.message);
        res.status(500).json({ 
          error: 'Failed to fetch stock data',
          details: error.message 
        });
      }
    })
     .post(async function (req, res){
       const stock = req.body.stock;
       const like = req.body.like === true ? true : false;
       const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
       
       try {
         const stockData = await fetchStockData(stock, like, ip);
         const response = {
           stockData: {
             stock: stockData.symbol,
             price: parseFloat(stockData.price),
             likes: stockData.likes
           }
         };
         
         res.json(response);
       } catch (error) {
         res.status(500).json({ 
           error: 'Failed to fetch stock data',
           details: error.message 
         });
       }
     });
  
  app.route('/api/stock-prices/:stock').get(async function (req, res){
    const stock = req.params.stock;
    const like = req.query.like === 'true';
    const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
    
    try {
      const stockData = await fetchStockData(stock, like, ip);
      const response = {
        stockData:{
          stock: stockData.symbol,
          price: parseFloat(stockData.price),
          likes: stockData.likes
        }
      };
      res.json(response);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch stock data' });
    }
  });

  app.route('/api/stock-prices/:stock/:stock2')
    .get(async function (req, res){
      const stock = req.params.stock;
      const stock2 = req.params.stock2;
      const like = req.query.like === 'true';
      const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
      
      try {
        const [stock1Data, stock2Data] = await Promise.all([
          fetchStockData(stock, like, ip),
          fetchStockData(stock2, like, ip)
        ]);
        
        // Calculate rel_likes
        const likes1 = stock1Data.likes;
        const likes2 = stock2Data.likes;
        const relLikes1 = likes1 - likes2;
        const relLikes2 = likes2 - likes1;
        
        const stocks = [
          {
            stock: stock1Data.symbol,
            price: stock1Data.price,
            rel_likes: relLikes1
          },
          {
            stock: stock2Data.symbol,
            price: stock2Data.price,
            rel_likes: relLikes2
          }
        ];
        
        const response = {
          stockData: stocks
        };

        res.json(response);
      } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stock data' });
      }
    });

  app.route('/api/stock-prices/:stock/:stock2/:like')
    .get(async function (req, res){
      const stock = req.params.stock;
      const stock2 = req.params.stock2;
      const like = req.params.like === 'true';
      const ip = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
      
      try {
        const [stock1Data, stock2Data] = await Promise.all([
          fetchStockData(stock, like, ip),
          fetchStockData(stock2, like, ip)
        ]);
        
        // Calculate rel_likes (difference between likes)
        const likes1 = stock1Data.likes;
        const likes2 = stock2Data.likes;
        const relLikes1 = likes1 - likes2;
        const relLikes2 = likes2 - likes1;
        
        const stocks = [
          {
            stock: stock1Data.symbol,
            price: stock1Data.price,
            rel_likes: relLikes1
          },
          {
            stock: stock2Data.symbol,
            price: stock2Data.price,
            rel_likes: relLikes2
          }
        ];

        const response = {
          stockData: stocks
        };

        res.json(response);
      } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stock data' });
      }
    });

    
    
};
