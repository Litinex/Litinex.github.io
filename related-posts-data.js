/* eslint-disable */
(() => {
  window.__BLOG_RELATED_POSTS__ = {
  "week23-mt-dataset-mask-encoder-decoder": [
    {
      "id": "week21-bptt-rnn-gru-lstm-comparison",
      "reason": "翻译实验里的 GRU 怎样记住前文？先回看更新门和重置门。"
    },
    {
      "id": "week20-rnn-scratch-concise-perplexity",
      "reason": "从单个字符的状态更新，回看填充为什么会改变最后一步的隐状态。"
    },
    {
      "id": "week19-sequence-text-language-model-data",
      "reason": "先弄清词元、词表和批次，方便对照英法句对的处理过程。"
    }
  ],
  "gpt-6-3-astra-frontier-model-comparison": [
    {
      "id": "llm-nlp-era-summary",
      "reason": "回到翻译、问答和事实核查这些具体任务，看看榜单以外还该问什么。"
    },
    {
      "id": "week18-resnet-densenet-controlled-comparison",
      "reason": "换一个小规模的例子，看看怎样把训练预算、指标和测试条件写清楚。"
    }
  ],
  "week22-deep-rnn-bidirectional-leakage": [
    {
      "id": "week20-rnn-scratch-concise-perplexity",
      "reason": "先把单向循环的状态传递画清楚，再看反向分支多用了哪些信息。"
    },
    {
      "id": "week19-sequence-text-language-model-data",
      "reason": "把输入和标签逐位对齐，检查预测时到底能看到哪些字符。"
    },
    {
      "id": "week14-model-parameters-device-house-validation-review",
      "reason": "另一个容易忽略的泄漏入口，藏在训练前的数据预处理中。"
    }
  ],
  "week21-bptt-rnn-gru-lstm-comparison": [
    {
      "id": "week19-sequence-text-language-model-data",
      "reason": "回到字符批次的构造，理解一段序列的起点和终点。"
    },
    {
      "id": "week13-backprop-initialization-house-price-review",
      "reason": "先算通普通网络的反向传播，再把计算沿时间轴展开。"
    },
    {
      "id": "week23-mt-dataset-mask-encoder-decoder",
      "reason": "看看循环单元怎样在翻译中分别承担编码和解码。"
    }
  ],
  "week20-rnn-scratch-concise-perplexity": [
    {
      "id": "week10-pytorch-tensor-autograd-review",
      "reason": "回到自动求导和 detach，弄清跨批次保留的状态和梯度有什么不同。"
    },
    {
      "id": "week22-deep-rnn-bidirectional-leakage",
      "reason": "当循环层变深或者多了一个方向，隐状态的形状怎样变化？"
    },
    {
      "id": "week23-mt-dataset-mask-encoder-decoder",
      "reason": "从字符生成走向翻译，看看最后一个有效位置为什么重要。"
    }
  ],
  "week19-sequence-text-language-model-data": [
    {
      "id": "python-naive-bayes-spam-filter",
      "reason": "把同样的文本交给邮件分类器，比较词袋和有顺序的字符序列。"
    },
    {
      "id": "python-string-container-basic",
      "reason": "用字符串切片、替换和分割练习词表建立前的清洗步骤。"
    },
    {
      "id": "week22-deep-rnn-bidirectional-leakage",
      "reason": "如果把后面的字符喂给模型，下一步预测还算公平吗？"
    }
  ],
  "week18-resnet-densenet-controlled-comparison": [
    {
      "id": "week15-convolution-pooling-lenet-review",
      "reason": "从 LeNet 的混淆矩阵开始，练习找出最容易认错的类别。"
    },
    {
      "id": "week16-alexnet-vgg-nin-googlenet-review",
      "reason": "把参数量、输入尺寸和实际训练过的模型分开记录。"
    },
    {
      "id": "week21-bptt-rnn-gru-lstm-comparison",
      "reason": "换成循环网络，再做一次固定训练轮数的对照。"
    }
  ],
  "week17-batchnorm-resnet-densenet-review": [
    {
      "id": "week15-convolution-pooling-lenet-review",
      "reason": "残差相加前先检查尺寸。卷积的步幅和通道数会改变哪些维度？"
    },
    {
      "id": "week14-model-parameters-device-house-validation-review",
      "reason": "沿着参数与缓冲区的区别，理解 BatchNorm 的运行统计如何保存。"
    }
  ],
  "week16-alexnet-vgg-nin-googlenet-review": [
    {
      "id": "week18-resnet-densenet-controlled-comparison",
      "reason": "把不同网络放回同一份数据和训练预算，再比较曲线和错误样本。"
    },
    {
      "id": "week14-model-parameters-device-house-validation-review",
      "reason": "从重复的网络块回到层和参数的注册，看看框架怎样组织模型。"
    }
  ],
  "week15-convolution-pooling-lenet-review": [
    {
      "id": "week11-linear-softmax-regression-review",
      "reason": "同样用 Fashion-MNIST，先看一个没有卷积层的分类器怎样工作。"
    },
    {
      "id": "week17-batchnorm-resnet-densenet-review",
      "reason": "弄懂基本卷积后，再看特征相加和沿通道拼接的区别。"
    }
  ],
  "week14-model-parameters-device-house-validation-review": [
    {
      "id": "pytorch-tensor-numpy-conversion",
      "reason": "数据预处理涉及两种数组时，先确认改动一边会不会影响另一边。"
    },
    {
      "id": "week10-pytorch-tensor-autograd-review",
      "reason": "回看梯度和计算图，理清参数更新依赖哪些张量。"
    },
    {
      "id": "week22-deep-rnn-bidirectional-leakage",
      "reason": "对照字符预测中的未来信息泄漏，辨认另一种不公平的验证。"
    }
  ],
  "structured-development-data-flow-diagram-guide": [
    {
      "id": "software-testing-project-management-quality-guide",
      "reason": "订单在图里走通以后，哪些流程还需要写测试来验证？"
    },
    {
      "id": "technical-notes-method",
      "reason": "把画图时做过的判断记下来，方便日后解释每个处理步骤。"
    }
  ],
  "software-testing-project-management-quality-guide": [
    {
      "id": "software-development-models-beginner-guide",
      "reason": "测试和验收应该在哪个阶段安排？回到开发模型里看。"
    },
    {
      "id": "structured-development-data-flow-diagram-guide",
      "reason": "沿着订单数据的去向，找出最容易漏测的环节。"
    }
  ],
  "week13-backprop-initialization-house-price-review": [
    {
      "id": "week10-pytorch-tensor-autograd-review",
      "reason": "把手算梯度交给自动求导核对，先看梯度怎样沿计算图传递。"
    },
    {
      "id": "week6-regression-learning-review",
      "reason": "在房价模型之前，先用一条直线理解回归与交叉验证。"
    }
  ],
  "software-development-models-beginner-guide": [
    {
      "id": "software-testing-project-management-quality-guide",
      "reason": "选定开发方式后，怎样给测试、风险和进度留出位置？"
    },
    {
      "id": "software-design-patterns-cheatsheet",
      "reason": "开发过程会变化，代码里经常变化的部分又可以怎样组织？"
    }
  ],
  "week12-mlp-regularization-review": [
    {
      "id": "week6-regression-learning-review",
      "reason": "把神经网络的权重衰减和岭回归放在一起看。"
    },
    {
      "id": "week14-model-parameters-device-house-validation-review",
      "reason": "判断模型有没有过拟合，还得先保证验证数据独立。"
    },
    {
      "id": "week17-batchnorm-resnet-densenet-review",
      "reason": "比较 Dropout 和 BatchNorm 在训练与推理时各自做了什么。"
    }
  ],
  "pytorch-tensor-numpy-conversion": [
    {
      "id": "week10-pytorch-tensor-autograd-review",
      "reason": "把数组互转放回张量的日常操作里，顺便核对形状与广播。"
    },
    {
      "id": "week14-model-parameters-device-house-validation-review",
      "reason": "当模型和数据需要迁移设备时，还得检查哪些状态？"
    }
  ],
  "week11-linear-softmax-regression-review": [
    {
      "id": "week6-regression-learning-review",
      "reason": "先从直线斜率和残差理解线性回归要做什么。"
    },
    {
      "id": "python-logistic-regression-sigmoid-classification",
      "reason": "从二分类的 Sigmoid 出发，再看 softmax 怎样处理多个类别。"
    },
    {
      "id": "week15-convolution-pooling-lenet-review",
      "reason": "换成卷积网络，观察同一类衣物图像怎样被分类。"
    }
  ],
  "software-designer-cryptography-cheatsheet": [
    {
      "id": "software-design-patterns-cheatsheet",
      "reason": "同一门考试的另一组速查笔记，按使用场景辨认设计模式。"
    },
    {
      "id": "software-development-models-beginner-guide",
      "reason": "从项目的需求和风险出发，复习开发模型的选择。"
    }
  ],
  "software-design-patterns-cheatsheet": [
    {
      "id": "software-development-models-beginner-guide",
      "reason": "把代码层面的变化放回项目中，看看需求变化怎样影响开发方式。"
    },
    {
      "id": "technical-notes-method",
      "reason": "记下选择某种模式的原因，比单独记住名字更容易回想。"
    }
  ],
  "week10-pytorch-tensor-autograd-review": [
    {
      "id": "pytorch-tensor-numpy-conversion",
      "reason": "一个小实验可以看清，张量和数组什么时候会共享内存。"
    },
    {
      "id": "week13-backprop-initialization-house-price-review",
      "reason": "沿着同一张计算图，对照手算结果和框架给出的梯度。"
    }
  ],
  "week9-association-analysis-fp-growth-review": [
    {
      "id": "python-naive-bayes-spam-filter",
      "reason": "从商品是否共同出现，换到某个词出现后邮件属于哪一类的概率。"
    },
    {
      "id": "python-list-basic",
      "reason": "把每笔交易写成一个列表，先练习遍历、查找和计数。"
    }
  ],
  "week8-kmeans-clustering-learning-review": [
    {
      "id": "python-knn-basic-algorithm",
      "reason": "两种方法都要量距离，K 个邻居和 K 个簇各自代表什么？"
    },
    {
      "id": "week6-regression-learning-review",
      "reason": "再看平方误差怎样用来衡量一条直线的拟合程度。"
    }
  ],
  "week7-regression-tree-learning-review": [
    {
      "id": "python-decision-tree-beginner-guide",
      "reason": "先看分类树怎样选择问题，再比较回归树在叶节点里存什么。"
    },
    {
      "id": "week5-adaboost-learning-review",
      "reason": "把树简化成只有一次判断的树桩，还能做什么？"
    }
  ],
  "week6-regression-learning-review": [
    {
      "id": "week11-linear-softmax-regression-review",
      "reason": "用 PyTorch 再做一次线性回归，把拟合过程拆成训练步骤。"
    },
    {
      "id": "week13-backprop-initialization-house-price-review",
      "reason": "换到房价数据，看看交叉验证和特征处理怎样接起来。"
    }
  ],
  "week5-adaboost-learning-review": [
    {
      "id": "python-decision-tree-beginner-guide",
      "reason": "从完整的决策树回看，树桩只保留了哪一次判断？"
    },
    {
      "id": "python-logistic-regression-sigmoid-classification",
      "reason": "同样做病马分类，换成概率模型后怎样给出预测？"
    }
  ],
  "python-logistic-regression-sigmoid-classification": [
    {
      "id": "week5-adaboost-learning-review",
      "reason": "接着读第五周的 AdaBoost，看看怎样让模型多关注分错的样本。"
    },
    {
      "id": "week11-linear-softmax-regression-review",
      "reason": "从两个类别扩展到十个类别，比较 Sigmoid 和 softmax。"
    },
    {
      "id": "week6-regression-learning-review",
      "reason": "名字里都有回归，输出概率与预测连续数值有什么区别？"
    }
  ],
  "python-naive-bayes-spam-filter": [
    {
      "id": "python-string-container-basic",
      "reason": "把邮件拆成词以前，先练习处理大小写、分隔符和两端空白。"
    },
    {
      "id": "week19-sequence-text-language-model-data",
      "reason": "词袋忽略了先后顺序。想保留顺序，可以怎样准备文本？"
    }
  ],
  "python-decision-tree-beginner-guide": [
    {
      "id": "python-if-elif-else",
      "reason": "沿着一条树枝走到底，就是连续做几次条件判断。"
    },
    {
      "id": "week7-regression-tree-learning-review",
      "reason": "把叶节点的类别换成数值，决策树也能用来估计连续结果。"
    },
    {
      "id": "week5-adaboost-learning-review",
      "reason": "如果每棵树都只问一个问题，能把许多棵合起来用吗？"
    }
  ],
  "python-knn-basic-algorithm": [
    {
      "id": "week8-kmeans-clustering-learning-review",
      "reason": "同样要计算距离，没有现成标签时还能怎样把样本分组？"
    },
    {
      "id": "python-list-basic",
      "reason": "把邻居的距离存进列表，练习排序和取前 K 项。"
    },
    {
      "id": "python-logistic-regression-sigmoid-classification",
      "reason": "同一个分类问题，还可以先估计概率再做决定。"
    }
  ],
  "python-tuple-basic": [
    {
      "id": "python-list-basic",
      "reason": "比较列表和元组，判断一行成绩里的哪些内容需要修改。"
    },
    {
      "id": "python-if-elif-else",
      "reason": "把平均分恰好等于 90 的情况单独拿出来，练习边界判断。"
    },
    {
      "id": "python-operators",
      "reason": "用加法和除法手算一位同学的成绩，核对程序输出。"
    }
  ],
  "python-string-container-basic": [
    {
      "id": "python-string-definition",
      "reason": "回到引号、转义和格式化，练习把结果写进一句话。"
    },
    {
      "id": "python-naive-bayes-spam-filter",
      "reason": "把分割和查找用到真实文本里，看看邮件怎样变成词的集合。"
    }
  ],
  "python-list-basic": [
    {
      "id": "python-tuple-basic",
      "reason": "如果每行的字段固定，可以用元组来组织一份成绩单。"
    },
    {
      "id": "python-knn-basic-algorithm",
      "reason": "把排好序的列表切出前 K 项，就接近了最近邻分类的一步。"
    }
  ],
  "python-if-elif-else": [
    {
      "id": "python-string-container-basic",
      "reason": "把几个字符串检查合在一个条件里，试着找出会被漏掉的输入。"
    },
    {
      "id": "python-decision-tree-beginner-guide",
      "reason": "条件由人写好是分支判断，由样本来选问题又会怎样？"
    }
  ],
  "python-operators": [
    {
      "id": "python-literals-variables",
      "reason": "同样是加号，参与运算的值是什么类型会改变结果。"
    },
    {
      "id": "python-tuple-basic",
      "reason": "把求和、除法和比较放进一张成绩单里一起用。"
    }
  ],
  "python-input-output": [
    {
      "id": "python-literals-variables",
      "reason": "接到输入后，先分清字符串和数字分别表示什么。"
    },
    {
      "id": "python-if-elif-else",
      "reason": "根据输入给出不同回应，试试判断正数、负数和零。"
    }
  ],
  "python-string-definition": [
    {
      "id": "python-string-container-basic",
      "reason": "把已经写好的字符串拆开，按位置取字符或替换一段文字。"
    },
    {
      "id": "python-operators",
      "reason": "试着在 f-string 的花括号里放一个算式。"
    }
  ],
  "python-literals-variables": [
    {
      "id": "python-input-output",
      "reason": "名字里的值也可以来自键盘。看看输入的数字为什么还是字符串。"
    },
    {
      "id": "python-operators",
      "reason": "比较整数、浮点数参与运算时的输出。"
    }
  ],
  "llm-nlp-era-summary": [
    {
      "id": "python-naive-bayes-spam-filter",
      "reason": "从一封垃圾邮件出发，看一个专门为文本分类设计的模型。"
    },
    {
      "id": "week23-mt-dataset-mask-encoder-decoder",
      "reason": "把翻译任务拆开，看看词表和填充怎样影响一次小实验。"
    },
    {
      "id": "gpt-6-3-astra-frontier-model-comparison",
      "reason": "带着评价方式与使用成本这两个问题，读一篇具体的模型对比。"
    }
  ],
  "python-hello-world": [
    {
      "id": "python-string-definition",
      "reason": "把固定的问候改成带名字的自我介绍。"
    },
    {
      "id": "python-input-output",
      "reason": "让程序开口问一句，再用收到的名字打招呼。"
    }
  ],
  "technical-notes-method": [
    {
      "id": "pytorch-tensor-numpy-conversion",
      "reason": "用三个能复现的小实验，把一件容易弄混的事写明白。"
    },
    {
      "id": "week18-resnet-densenet-controlled-comparison",
      "reason": "当笔记里有多组成绩时，怎样写清比较条件和结论的范围？"
    }
  ],
  "life-fragments-writing": [
    {
      "id": "llm-nlp-era-summary",
      "reason": "把整理片段的办法用在阅读中，看看一篇长综述怎样围绕问题展开。"
    }
  ]
};
})();
