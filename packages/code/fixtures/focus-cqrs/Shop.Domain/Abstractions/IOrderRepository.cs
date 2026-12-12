namespace Shop.Domain.Abstractions;

public interface IOrderRepository
{
    Order? Find(int id);
}
